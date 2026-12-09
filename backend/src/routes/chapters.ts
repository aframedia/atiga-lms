import { Hono } from "hono";
import { z } from "zod";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { authRequired, requireRole, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

const schema = z.object({
  title: z.string().min(1),
  description: z.string().optional().nullable(),
  idx: z.number().int().optional().default(0),
});

async function checkCourseAccess(courseId: string, user: AuthUser) {
  const course = await queryOne<any>("SELECT * FROM lms_course WHERE id = ?", [courseId]);
  if (!course) throw new AppError(404, "Course not found");
  if (user.role !== "admin" && String(course.instructor_id) !== String(user.id)) throw new AppError(403, "Only the course instructor or an admin can manage chapters");
  return course;
}

router.get("/courses/:courseId/chapters", async (c) => {
  const courseId = c.req.param("courseId");
  const rows = await query<any>("SELECT * FROM course_chapter WHERE course_id = ? ORDER BY idx ASC, id ASC", [courseId]);
  return c.json(rows);
});

router.post("/courses/:courseId/chapters", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const courseId = c.req.param("courseId") ?? "";
  await checkCourseAccess(courseId, user);
  const body = await c.req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const id = crypto.randomUUID();
  await query("INSERT INTO course_chapter (id, course_id, title, description, idx) VALUES (?, ?, ?, ?, ?)", [id, courseId, parsed.data.title, parsed.data.description ?? null, parsed.data.idx]);
  const row = await queryOne<any>("SELECT * FROM course_chapter WHERE id = ?", [id]);
  return c.json(row, 201);
});

router.patch("/chapters/:id", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id");
  const ch = await queryOne<any>("SELECT * FROM course_chapter WHERE id = ?", [id]);
  if (!ch) throw new AppError(404, "Chapter not found");
  await checkCourseAccess(ch.course_id, user);
  const body = await c.req.json().catch(() => ({}));
  const parsed = schema.partial().safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d: any = parsed.data;
  const fields: string[] = []; const params: any[] = [];
  for (const [k, v] of Object.entries(d)) { if (v !== undefined) { fields.push(`${k} = ?`); params.push(v); } }
  if (fields.length) await query(`UPDATE course_chapter SET ${fields.join(", ")} WHERE id = ?`, [...params, id]);
  return c.json(await queryOne<any>("SELECT * FROM course_chapter WHERE id = ?", [id]));
});

router.delete("/chapters/:id", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id");
  const ch = await queryOne<any>("SELECT * FROM course_chapter WHERE id = ?", [id]);
  if (!ch) throw new AppError(404, "Chapter not found");
  await checkCourseAccess(ch.course_id, user);
  await query("DELETE FROM course_chapter WHERE id = ?", [id]);
  return c.json({ ok: true });
});

export default router;
