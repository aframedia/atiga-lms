import { Hono } from "hono";
import { query, queryOne } from "../db";
import { authRequired, requireRole, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

router.get("/stats/overview", authRequired, requireRole("admin"), async (c) => {
  const users = await queryOne<any>("SELECT COUNT(*) as n FROM users");
  const courses = await queryOne<any>("SELECT COUNT(*) as n FROM lms_course");
  const enrollments = await queryOne<any>("SELECT COUNT(*) as n FROM lms_enrollment");
  const submissions = await queryOne<any>("SELECT COUNT(*) as n FROM lms_quiz_submission");
  const assignmentSubs = await queryOne<any>("SELECT COUNT(*) as n FROM lms_assignment_submission");
  return c.json({
    users: Number(users?.n || 0),
    courses: Number(courses?.n || 0),
    enrollments: Number(enrollments?.n || 0),
    quiz_submissions: Number(submissions?.n || 0),
    assignment_submissions: Number(assignmentSubs?.n || 0),
  });
});

router.get("/stats/instructor", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const courses = await query<any>("SELECT id, title FROM lms_course WHERE instructor_id = ?", [user.id]);
  const ids = courses.map((r: any) => r.id);
  let enrollments = 0;
  let avgRating: number | null = null;
  if (ids.length) {
    const placeholders = ids.map(() => "?").join(",");
    const e = await queryOne<any>(`SELECT COUNT(*) as n FROM lms_enrollment WHERE course_id IN (${placeholders}) AND status != 'dropped'`, ids);
    enrollments = Number(e?.n || 0);
    const r = await queryOne<any>(`SELECT AVG(rating) as avg_rating FROM lms_course_review WHERE course_id IN (${placeholders})`, ids);
    avgRating = r?.avg_rating ? Number(r.avg_rating) : null;
  }
  return c.json({ courses: courses.length, course_list: courses, enrollments, avg_rating: avgRating });
});

router.get("/stats/student", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const enrolled = await queryOne<any>("SELECT COUNT(*) as n FROM lms_enrollment WHERE user_id = ? AND status != 'dropped'", [user.id]);
  const completed = await queryOne<any>("SELECT COUNT(*) as n FROM lms_course_progress WHERE user_id = ? AND completed = 1", [user.id]);
  const certs = await queryOne<any>("SELECT COUNT(*) as n FROM lms_certificate WHERE user_id = ?", [user.id]);
  const quizAvg = await queryOne<any>("SELECT AVG(score / NULLIF(total_marks, 0) * 100) as avg_pct FROM lms_quiz_submission WHERE user_id = ?", [user.id]);
  return c.json({
    enrolled_courses: Number(enrolled?.n || 0),
    completed_lessons: Number(completed?.n || 0),
    certificates: Number(certs?.n || 0),
    quiz_avg_percentage: quizAvg?.avg_pct ? Math.round(Number(quizAvg.avg_pct) * 100) / 100 : null,
  });
});

export default router;
