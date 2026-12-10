import { Hono } from "hono";
import { z } from "zod";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { authRequired, requireRole, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

const schema = z.object({
  title: z.string().min(1),
  description: z.string().optional().nullable(),
  lesson_id: z.string().min(1).optional().nullable(),
  due_date: z.string().optional().nullable(),
  total_marks: z.number().optional().nullable(),
});

async function checkCourseAccess(courseId: string, user: AuthUser) {
  const course = await queryOne<any>("SELECT * FROM lms_course WHERE id = ?", [courseId]);
  if (!course) throw new AppError(404, "Course not found");
  if (user.role !== "admin" && String(course.instructor_id) !== String(user.id)) throw new AppError(403, "Only the course instructor or an admin can manage assignments");
  return course;
}

router.get("/courses/:courseId/assignments", async (c) => {
  const courseId = c.req.param("courseId");
  return c.json(await query<any>("SELECT * FROM lms_assignment WHERE course_id = ? ORDER BY id ASC", [courseId]));
});

router.post("/courses/:courseId/assignments", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const courseId = c.req.param("courseId") ?? "";
  await checkCourseAccess(courseId, user);
  const body = await c.req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;
  const id = crypto.randomUUID();
  await query("INSERT INTO lms_assignment (id, course_id, lesson_id, title, description, due_date, total_marks) VALUES (?, ?, ?, ?, ?, ?, ?)", [id, courseId, d.lesson_id ?? null, d.title, d.description ?? null, d.due_date ?? null, d.total_marks ?? null]);
  return c.json(await queryOne<any>("SELECT * FROM lms_assignment WHERE id = ?", [id]), 201);
});

router.get("/assignments/:id", async (c) => {
  const id = c.req.param("id");
  const row = await queryOne<any>("SELECT * FROM lms_assignment WHERE id = ?", [id]);
  if (!row) throw new AppError(404, "Assignment not found");
  return c.json(row);
});

router.post("/assignments/:id/submit", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id");
  const assignment = await queryOne<any>("SELECT * FROM lms_assignment WHERE id = ?", [id]);
  if (!assignment) throw new AppError(404, "Assignment not found");
  const body = await c.req.json().catch(() => ({}));
  const content = body?.content ?? null;
  const fileUrl = body?.file_url ?? null;
  if (!content && !fileUrl) throw new AppError(400, "Provide content or file_url");
  await query(
    "INSERT INTO lms_assignment_submission (assignment_id, user_id, content, file_url, status) VALUES (?, ?, ?, ?, 'submitted') ON DUPLICATE KEY UPDATE content = VALUES(content), file_url = VALUES(file_url), status = 'submitted', submitted_at = NOW()",
    [id, user.id, content, fileUrl],
  );
  const sub = await queryOne<any>("SELECT * FROM lms_assignment_submission WHERE assignment_id = ? AND user_id = ?", [id, user.id]);
  return c.json(sub, 201);
});

router.get("/assignments/:id/submissions", authRequired, requireRole("instructor", "admin"), async (c) => {
  const id = c.req.param("id");
  const assignment = await queryOne<any>("SELECT * FROM lms_assignment WHERE id = ?", [id]);
  if (!assignment) throw new AppError(404, "Assignment not found");
  return c.json(await query<any>(
    "SELECT s.*, u.name as student_name, u.email as student_email FROM lms_assignment_submission s JOIN users u ON u.id = s.user_id WHERE s.assignment_id = ? ORDER BY s.submitted_at DESC",
    [id],
  ));
});

router.delete("/submissions/:id", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id");
  const sub = await queryOne<any>(
    `SELECT s.*, a.course_id, co.instructor_id as course_instructor_id
     FROM lms_assignment_submission s
     LEFT JOIN lms_assignment a ON a.id = s.assignment_id
     LEFT JOIN lms_course co ON co.id = a.course_id
     WHERE s.id = ?`,
    [id],
  );
  if (!sub) throw new AppError(404, "Submission not found");
  const isAuthor = String(sub.user_id) === String(user.id);
  const isInstructor = String(sub.course_instructor_id) === String(user.id);
  if (!isAuthor && !isInstructor && user.role !== "admin") {
    throw new AppError(403, "Only the author, the course instructor, or an admin can withdraw this submission");
  }
  await query("DELETE FROM lms_assignment_submission WHERE id = ?", [id]);
  return c.json({ ok: true });
});

router.patch("/submissions/:id/grade", authRequired, requireRole("instructor", "admin"), async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => ({}));
  const gradeSchema = z.object({ grade: z.number(), feedback: z.string().optional().nullable() });
  const parsed = gradeSchema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const sub = await queryOne<any>("SELECT * FROM lms_assignment_submission WHERE id = ?", [id]);
  if (!sub) throw new AppError(404, "Submission not found");
  await query("UPDATE lms_assignment_submission SET grade = ?, feedback = ?, status = 'graded' WHERE id = ?", [parsed.data.grade, parsed.data.feedback ?? null, id]);
  return c.json(await queryOne<any>("SELECT * FROM lms_assignment_submission WHERE id = ?", [id]));
});

export default router;
