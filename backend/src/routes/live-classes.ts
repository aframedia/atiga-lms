import { Hono } from "hono";
import { z } from "zod";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { authRequired, optionalAuth, requireRole, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

const SELECT = `SELECT lc.*, co.title as course_title, co.instructor_id as course_instructor_id,
  b.title as batch_title, u.name as instructor_name
  FROM lms_live_class lc
  LEFT JOIN lms_course co ON co.id = lc.course_id
  LEFT JOIN lms_batch b ON b.id = lc.batch_id
  LEFT JOIN users u ON u.id = lc.instructor_id`;

function computeStatus(row: any): "scheduled" | "live" | "ended" {
  const start = new Date(row.start_time).getTime();
  const end = start + Number(row.duration_minutes || 60) * 60_000;
  const now = Date.now();
  if (now < start) return "scheduled";
  if (now < end) return "live";
  return "ended";
}

function isEnded(row: any): boolean {
  return computeStatus(row) === "ended";
}

/** A caller may see the meeting URL only if they teach the course, are an
 * admin, or are enrolled in the course or the batch. */
async function canSeeMeeting(user: AuthUser | undefined, row: any): Promise<boolean> {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (String(row.instructor_id) === String(user.id)) return true;
  if (String(row.course_instructor_id) === String(user.id)) return true;
  const courseEnrolled = await queryOne<any>(
    "SELECT id FROM lms_enrollment WHERE user_id = ? AND course_id = ? AND status != 'dropped'",
    [user.id, row.course_id],
  );
  if (courseEnrolled) return true;
  if (row.batch_id) {
    const batchEnrolled = await queryOne<any>(
      "SELECT id FROM lms_batch_enrollment WHERE user_id = ? AND batch_id = ? AND status != 'dropped'",
      [user.id, row.batch_id],
    );
    if (batchEnrolled) return true;
  }
  return false;
}

async function present(row: any, user: AuthUser | undefined) {
  const entitled = await canSeeMeeting(user, row);
  return {
    ...row,
    status: computeStatus(row),
    meeting_url: entitled ? row.meeting_url : null,
  };
}

async function presentMany(rows: any[], user: AuthUser | undefined) {
  return Promise.all(rows.map((r) => present(r, user)));
}

function getUser(c: any): AuthUser | undefined {
  return c.get("user") as AuthUser | undefined;
}

/** Normalize a datetime input ("2027-01-10T10:00", "2027-01-10 10:00:00",
 * ISO) to MySQL DATETIME "YYYY-MM-DD HH:mm:ss", or null when invalid. */
function toMysqlDatetime(value: string): string | null {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

const meetingUrlSchema = z
  .string()
  .url("meeting_url must be a valid URL")
  .refine((v) => v.startsWith("http://") || v.startsWith("https://"), "meeting_url must start with http:// or https://");

const createSchema = z.object({
  course_id: z.string().min(1),
  batch_id: z.string().optional().nullable(),
  title: z.string().min(1),
  description: z.string().optional().nullable(),
  start_time: z.string().min(1),
  duration_minutes: z.number().int().min(1).max(480).optional().default(60),
  meeting_url: meetingUrlSchema.optional().nullable(),
});

const patchSchema = z.object({
  batch_id: z.string().optional().nullable(),
  title: z.string().min(1).optional(),
  description: z.string().optional().nullable(),
  start_time: z.string().min(1).optional(),
  duration_minutes: z.number().int().min(1).max(480).optional(),
  meeting_url: meetingUrlSchema.optional().nullable(),
});

async function checkCourseAccess(courseId: string, user: AuthUser) {
  const course = await queryOne<any>("SELECT * FROM lms_course WHERE id = ?", [courseId]);
  if (!course) throw new AppError(404, "Course not found");
  if (user.role !== "admin" && String(course.instructor_id) !== String(user.id)) {
    throw new AppError(403, "Only the course instructor or an admin can manage live classes");
  }
  return course;
}

async function checkClassAccess(id: string, user: AuthUser) {
  const row = await queryOne<any>(`${SELECT} WHERE lc.id = ?`, [id]);
  if (!row) throw new AppError(404, "Live class not found");
  await checkCourseAccess(row.course_id, user);
  return row;
}

/** True when [start, end) overlaps an existing class for the same instructor
 * or the same batch. `excludeId` skips one class (for PATCH). */
async function hasOverlap(opts: {
  instructorId: string;
  batchId: string | null;
  startMysql: string;
  endMysql: string;
  excludeId?: string;
}): Promise<boolean> {
  const params: any[] = [opts.endMysql, opts.startMysql, opts.instructorId];
  let sql = `SELECT id FROM lms_live_class
    WHERE start_time < ? AND DATE_ADD(start_time, INTERVAL duration_minutes MINUTE) > ?
    AND instructor_id = ?`;
  if (opts.batchId) {
    sql += " OR (start_time < ? AND DATE_ADD(start_time, INTERVAL duration_minutes MINUTE) > ? AND batch_id = ?)";
    params.push(opts.endMysql, opts.startMysql, opts.batchId);
  }
  if (opts.excludeId) {
    sql = `SELECT id FROM (${sql}) t WHERE t.id != ?`;
    params.push(opts.excludeId);
  }
  const row = await queryOne<any>(sql, params);
  return !!row;
}

function endMysql(startMysql: string, durationMinutes: number): string {
  const d = new Date(startMysql.replace(" ", "T"));
  return toMysqlDatetime(new Date(d.getTime() + durationMinutes * 60_000).toISOString())!;
}

router.get("/live-classes", optionalAuth, async (c) => {
  const q = c.req.query();
  const where: string[] = [];
  const params: any[] = [];
  if (q.course_id) { where.push("lc.course_id = ?"); params.push(q.course_id); }
  if (q.batch_id) { where.push("lc.batch_id = ?"); params.push(q.batch_id); }
  if (q.from) {
    const from = q.from.length === 10 ? `${q.from} 00:00:00` : q.from;
    where.push("lc.start_time >= ?"); params.push(from);
  }
  if (q.to) {
    const to = q.to.length === 10 ? `${q.to} 23:59:59` : q.to;
    where.push("lc.start_time <= ?"); params.push(to);
  }
  const rows = await query<any>(
    `${SELECT} ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY lc.start_time ASC`,
    params,
  );
  return c.json(await presentMany(rows, getUser(c)));
});

// Registered before /live-classes/:id so "my-live-classes" is not treated as an id.
router.get("/my-live-classes", authRequired, async (c) => {
  const user = getUser(c)!;
  const rows = await query<any>(
    `${SELECT} WHERE lc.instructor_id = ?
      OR lc.course_id IN (SELECT course_id FROM lms_enrollment WHERE user_id = ? AND status != 'dropped')
      OR lc.batch_id IN (SELECT batch_id FROM lms_batch_enrollment WHERE user_id = ? AND status != 'dropped')
    ORDER BY (lc.start_time < NOW()) ASC, lc.start_time ASC`,
    [user.id, user.id, user.id],
  );
  return c.json(await presentMany(rows, user));
});

router.get("/live-classes/:id", optionalAuth, async (c) => {
  const row = await queryOne<any>(`${SELECT} WHERE lc.id = ?`, [c.req.param("id")]);
  if (!row) throw new AppError(404, "Live class not found");
  return c.json(await present(row, getUser(c)));
});

router.get("/batches/:id/schedule", optionalAuth, async (c) => {
  const id = c.req.param("id");
  const batch = await queryOne<any>(
    `SELECT b.*, co.title as course_title, co.slug as course_slug,
      (SELECT COUNT(*) FROM lms_batch_enrollment be WHERE be.batch_id = b.id AND be.status != 'dropped') as enrolled_count
     FROM lms_batch b LEFT JOIN lms_course co ON co.id = b.course_id WHERE b.id = ?`,
    [id],
  );
  if (!batch) throw new AppError(404, "Batch not found");
  const classes = await query<any>(`${SELECT} WHERE lc.batch_id = ? ORDER BY lc.start_time ASC`, [id]);
  return c.json({ batch, live_classes: await presentMany(classes, getUser(c)) });
});

router.post("/live-classes", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = getUser(c)!;
  const body = await c.req.json().catch(() => ({}));
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;
  await checkCourseAccess(d.course_id, user);
  const startMysql = toMysqlDatetime(d.start_time);
  if (!startMysql) throw new AppError(400, "start_time must be a valid date and time");
  if (d.batch_id) {
    const batch = await queryOne<any>("SELECT * FROM lms_batch WHERE id = ?", [d.batch_id]);
    if (!batch) throw new AppError(404, "Batch not found");
    if (String(batch.course_id) !== String(d.course_id)) throw new AppError(400, "Batch does not belong to this course");
  }
  const end = endMysql(startMysql, d.duration_minutes);
  if (await hasOverlap({ instructorId: user.id, batchId: d.batch_id ?? null, startMysql, endMysql: end })) {
    throw new AppError(409, "This live class overlaps another class for the same instructor or batch");
  }
  const id = crypto.randomUUID();
  await query(
    "INSERT INTO lms_live_class (id, course_id, batch_id, title, description, start_time, duration_minutes, meeting_url, instructor_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [id, d.course_id, d.batch_id ?? null, d.title, d.description ?? null, startMysql, d.duration_minutes, d.meeting_url ?? null, user.id],
  );
  const row = await queryOne<any>(`${SELECT} WHERE lc.id = ?`, [id]);
  return c.json(await present(row, user), 201);
});

router.patch("/live-classes/:id", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = getUser(c)!;
  const id = c.req.param("id") ?? "";
  const existing = await checkClassAccess(id, user);
  if (isEnded(existing)) throw new AppError(400, "Cannot edit a live class that has already ended");
  const body = await c.req.json().catch(() => ({}));
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d: any = parsed.data;
  const fields: string[] = [];
  const params: any[] = [];
  let newStart = existing.start_time;
  let newDuration = Number(existing.duration_minutes);
  if (d.start_time !== undefined) {
    const startMysql = toMysqlDatetime(d.start_time);
    if (!startMysql) throw new AppError(400, "start_time must be a valid date and time");
    newStart = startMysql;
    fields.push("start_time = ?"); params.push(startMysql);
  }
  if (d.duration_minutes !== undefined) {
    newDuration = d.duration_minutes;
    fields.push("duration_minutes = ?"); params.push(d.duration_minutes);
  }
  if (d.batch_id !== undefined) {
    if (d.batch_id) {
      const batch = await queryOne<any>("SELECT * FROM lms_batch WHERE id = ?", [d.batch_id]);
      if (!batch) throw new AppError(404, "Batch not found");
      if (String(batch.course_id) !== String(existing.course_id)) throw new AppError(400, "Batch does not belong to this course");
    }
    fields.push("batch_id = ?"); params.push(d.batch_id ?? null);
  }
  for (const key of ["title", "description", "meeting_url"] as const) {
    if (d[key] !== undefined) { fields.push(`${key} = ?`); params.push(d[key] ?? null); }
  }
  const startMysql = typeof newStart === "string" ? newStart : toMysqlDatetime(new Date(newStart).toISOString())!;
  const newBatchId = d.batch_id !== undefined ? (d.batch_id ?? null) : existing.batch_id;
  const end = endMysql(startMysql, newDuration);
  if (await hasOverlap({ instructorId: String(existing.instructor_id ?? user.id), batchId: newBatchId, startMysql, endMysql: end, excludeId: id })) {
    throw new AppError(409, "This live class overlaps another class for the same instructor or batch");
  }
  if (fields.length) await query(`UPDATE lms_live_class SET ${fields.join(", ")} WHERE id = ?`, [...params, id]);
  const row = await queryOne<any>(`${SELECT} WHERE lc.id = ?`, [id]);
  return c.json(await present(row, user));
});

router.delete("/live-classes/:id", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = getUser(c)!;
  const id = c.req.param("id") ?? "";
  const existing = await checkClassAccess(id, user);
  if (computeStatus(existing) !== "scheduled") throw new AppError(400, "Only scheduled live classes can be deleted");
  await query("DELETE FROM lms_live_class WHERE id = ?", [id]);
  return c.json({ ok: true });
});

export default router;
