import { Hono } from "hono";
import { query } from "../db";
import { authRequired, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

router.get("/courses/:courseId/progress", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const courseId = c.req.param("courseId");
  const lessons = await query<any>("SELECT id FROM course_lesson WHERE course_id = ?", [courseId]);
  const done = await query<any>("SELECT lesson_id FROM lms_course_progress WHERE user_id = ? AND course_id = ? AND completed = 1", [user.id, courseId]);
  const completedIds = done.map((r: any) => String(r.lesson_id));
  const total = lessons.length;
  const percent = total ? Math.round((completedIds.length / total) * 100) : 0;
  return c.json({ course_id: courseId, total_lessons: total, completed_lessons: completedIds.length, completed_lesson_ids: completedIds, percent });
});

router.get("/me/progress", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const enrollments = await query<any>(
    `SELECT e.course_id, c.title as course_title, c.slug as course_slug FROM lms_enrollment e JOIN lms_course c ON c.id = e.course_id WHERE e.user_id = ? AND e.status != 'dropped'`,
    [user.id],
  );
  const summary = [];
  for (const e of enrollments) {
    const totalRow: any = await query("SELECT COUNT(*) as total FROM course_lesson WHERE course_id = ?", [e.course_id]);
    const doneRow: any = await query("SELECT COUNT(*) as done FROM lms_course_progress WHERE user_id = ? AND course_id = ? AND completed = 1", [user.id, e.course_id]);
    const total = Number(totalRow[0]?.total || 0);
    const done = Number(doneRow[0]?.done || 0);
    summary.push({ course_id: e.course_id, course_title: e.course_title, course_slug: e.course_slug, total_lessons: total, completed_lessons: done, percent: total ? Math.round((done / total) * 100) : 0 });
  }
  return c.json(summary);
});

export default router;
