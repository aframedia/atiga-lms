import { Hono } from "hono";
import { z } from "zod";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { authRequired, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

router.get("/courses/:courseId/reviews", async (c) => {
  const courseId = c.req.param("courseId");
  const avgRow = await queryOne<any>("SELECT AVG(rating) as avg_rating, COUNT(*) as count FROM lms_course_review WHERE course_id = ?", [courseId]);
  const list = await query<any>(
    "SELECT r.*, u.name as user_name FROM lms_course_review r JOIN users u ON u.id = r.user_id WHERE r.course_id = ? ORDER BY r.id DESC",
    [courseId],
  );
  return c.json({ avg_rating: avgRow?.avg_rating ? Number(avgRow.avg_rating) : null, count: Number(avgRow?.count || 0), reviews: list });
});

router.post("/courses/:courseId/reviews", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const courseId = c.req.param("courseId");
  const course = await queryOne("SELECT id FROM lms_course WHERE id = ?", [courseId]);
  if (!course) throw new AppError(404, "Course not found");
  const enrolled = await queryOne("SELECT id FROM lms_enrollment WHERE user_id = ? AND course_id = ? AND status != 'dropped'", [user.id, courseId]);
  if (!enrolled) throw new AppError(403, "You must be enrolled in this course to review it");
  const body = await c.req.json().catch(() => ({}));
  const parsed = z.object({ rating: z.number().int().min(1).max(5), review: z.string().optional().nullable() }).safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  await query(
    "INSERT INTO lms_course_review (course_id, user_id, rating, review) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE rating = VALUES(rating), review = VALUES(review)",
    [courseId, user.id, parsed.data.rating, parsed.data.review ?? null],
  );
  return c.json(await queryOne<any>("SELECT * FROM lms_course_review WHERE course_id = ? AND user_id = ?", [courseId, user.id]), 201);
});

export default router;
