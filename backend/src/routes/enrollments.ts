import { Hono } from "hono";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { authRequired, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

router.post("/courses/:courseId/enroll", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const courseId = c.req.param("courseId");
  const course = await queryOne<any>("SELECT id, price, is_paid FROM lms_course WHERE id = ?", [courseId]);
  if (!course) throw new AppError(404, "Course not found");
  const isPaid = Boolean(Number(course.is_paid)) && Number(course.price) > 0;
  if (isPaid) {
    const paid = await queryOne<any>(
      "SELECT id FROM lms_payment WHERE user_id = ? AND course_id = ? AND status = 'completed'",
      [user.id, courseId],
    );
    if (!paid) throw new AppError(400, "This is a paid course — complete checkout first");
  }
  const existing = await queryOne<any>("SELECT * FROM lms_enrollment WHERE user_id = ? AND course_id = ?", [user.id, courseId]);
  if (existing && existing.status !== "dropped") throw new AppError(409, "Already enrolled in this course");
  if (existing) {
    await query("UPDATE lms_enrollment SET status = 'enrolled' WHERE id = ?", [existing.id]);
    return c.json(await queryOne<any>("SELECT * FROM lms_enrollment WHERE id = ?", [existing.id]), 200);
  }
  const body = await c.req.json().catch(() => ({}));
  const batchId = body?.batch_id ? String(body.batch_id) : null;
  const id = crypto.randomUUID();
  await query("INSERT INTO lms_enrollment (id, user_id, course_id, batch_id, status) VALUES (?, ?, ?, ?, 'enrolled')", [id, user.id, courseId, batchId]);
  return c.json(await queryOne<any>("SELECT * FROM lms_enrollment WHERE id = ?", [id]), 201);
});

router.get("/me/enrollments", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const rows = await query<any>(
    `SELECT e.*, c.title as course_title, c.slug as course_slug, c.image as course_image, c.status as course_status
     FROM lms_enrollment e JOIN lms_course c ON c.id = e.course_id
     WHERE e.user_id = ? ORDER BY e.enrolled_at DESC`,
    [user.id],
  );
  return c.json(rows);
});

router.delete("/courses/:courseId/enroll", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const courseId = c.req.param("courseId");
  const existing = await queryOne<any>("SELECT * FROM lms_enrollment WHERE user_id = ? AND course_id = ?", [user.id, courseId]);
  if (!existing) throw new AppError(404, "Enrollment not found");
  await query("UPDATE lms_enrollment SET status = 'dropped' WHERE id = ?", [existing.id]);
  return c.json({ ok: true });
});

export default router;
