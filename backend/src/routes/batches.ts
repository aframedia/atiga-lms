import { Hono } from "hono";
import { z } from "zod";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { authRequired, requireRole, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

const schema = z.object({
  course_id: z.string().min(1),
  title: z.string().min(1),
  start_date: z.string().optional().nullable(),
  end_date: z.string().optional().nullable(),
  seats: z.number().int().optional().nullable(),
  status: z.string().optional().default("upcoming"),
});

router.get("/batches", async (c) => {
  const q = c.req.query();
  const where: string[] = []; const params: any[] = [];
  if (q.course_id) { where.push("course_id = ?"); params.push(q.course_id); }
  if (q.status) { where.push("status = ?"); params.push(q.status); }
  const sql = `SELECT b.*, (SELECT COUNT(*) FROM lms_batch_enrollment be WHERE be.batch_id = b.id AND be.status != 'dropped') as enrolled_count FROM lms_batch b ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY b.id DESC`;
  return c.json(await query<any>(sql, params));
});

router.get("/batches/:id", async (c) => {
  const id = c.req.param("id");
  const row = await queryOne<any>("SELECT * FROM lms_batch WHERE id = ?", [id]);
  if (!row) throw new AppError(404, "Batch not found");
  return c.json(row);
});

router.post("/batches", authRequired, requireRole("instructor", "admin"), async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;
  const id = crypto.randomUUID();
  await query("INSERT INTO lms_batch (id, course_id, title, start_date, end_date, seats, status) VALUES (?, ?, ?, ?, ?, ?, ?)", [id, d.course_id, d.title, d.start_date ?? null, d.end_date ?? null, d.seats ?? null, d.status]);
  return c.json(await queryOne<any>("SELECT * FROM lms_batch WHERE id = ?", [id]), 201);
});

router.post("/batches/:id/enroll", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id");
  const batch = await queryOne<any>("SELECT * FROM lms_batch WHERE id = ?", [id]);
  if (!batch) throw new AppError(404, "Batch not found");
  const existing = await queryOne<any>("SELECT * FROM lms_batch_enrollment WHERE batch_id = ? AND user_id = ?", [id, user.id]);
  if (existing && existing.status !== "dropped") throw new AppError(409, "Already enrolled in this batch");
  if (batch.seats) {
    const countRow = await queryOne<any>("SELECT COUNT(*) as n FROM lms_batch_enrollment WHERE batch_id = ? AND status != 'dropped'", [id]);
    if (Number(countRow?.n || 0) >= Number(batch.seats)) throw new AppError(409, "Batch is full");
  }
  if (existing) {
    await query("UPDATE lms_batch_enrollment SET status = 'enrolled' WHERE id = ?", [existing.id]);
    return c.json(await queryOne<any>("SELECT * FROM lms_batch_enrollment WHERE id = ?", [existing.id]));
  }
  const enrollmentId = crypto.randomUUID();
  await query("INSERT INTO lms_batch_enrollment (id, batch_id, user_id, status) VALUES (?, ?, ?, 'enrolled')", [enrollmentId, id, user.id]);
  // also enroll in the course itself
  await query("INSERT IGNORE INTO lms_enrollment (user_id, course_id, batch_id, status) VALUES (?, ?, ?, 'enrolled')", [user.id, batch.course_id, id]);
  return c.json(await queryOne<any>("SELECT * FROM lms_batch_enrollment WHERE id = ?", [enrollmentId]), 201);
});

router.get("/batches/:id/students", authRequired, requireRole("instructor", "admin"), async (c) => {
  const id = c.req.param("id");
  const batch = await queryOne("SELECT id FROM lms_batch WHERE id = ?", [id]);
  if (!batch) throw new AppError(404, "Batch not found");
  return c.json(await query<any>(
    "SELECT be.*, u.name, u.email FROM lms_batch_enrollment be JOIN users u ON u.id = be.user_id WHERE be.batch_id = ? ORDER BY be.id ASC",
    [id],
  ));
});

export default router;
