import { Hono } from "hono";
import { z } from "zod";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { authRequired, requireRole, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

const createSchema = z.object({
  course_id: z.string().min(1),
  lesson_id: z.string().min(1).optional().nullable(),
  title: z.string().min(1),
  description: z.string().optional().nullable(),
  passing_score: z.number().optional().default(50),
  time_limit_minutes: z.number().int().optional().nullable(),
  total_marks: z.number().optional().nullable(),
  questions: z.array(z.object({
    question_text: z.string().min(1),
    question_type: z.enum(["single", "multiple", "true_false"]),
    marks: z.number().optional().default(1),
    idx: z.number().int().optional().default(0),
    options: z.array(z.object({ option_text: z.string().min(1), is_correct: z.boolean().optional().default(false), idx: z.number().int().optional().default(0) })),
  })).optional().default([]),
});

function stripCorrect(quiz: any, include: boolean) {
  if (include) return quiz;
  return {
    ...quiz,
    questions: (quiz.questions || []).map((q: any) => ({
      ...q,
      options: (q.options || []).map((o: any) => { const { is_correct, ...rest } = o; return rest; }),
    })),
  };
}

async function loadQuiz(id: string) {
  const quiz = await queryOne<any>("SELECT * FROM lms_quiz WHERE id = ?", [id]);
  if (!quiz) return null;
  const questions = await query<any>("SELECT * FROM lms_question WHERE quiz_id = ? ORDER BY idx ASC, id ASC", [id]);
  for (const q of questions) {
    q.options = await query<any>("SELECT * FROM lms_option WHERE question_id = ? ORDER BY idx ASC, id ASC", [q.id]);
  }
  return { ...quiz, questions };
}

router.get("/quizzes", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const q = c.req.query();
  const where: string[] = [];
  const params: any[] = [];
  // students only see quizzes of published courses; instructors/admins see all
  if (user.role === "student") where.push("co.status = 'published'");
  if (q.course_id) { where.push("qz.course_id = ?"); params.push(q.course_id); }
  const rows = await query<any>(
    `SELECT qz.*, co.title as course_title, co.slug as course_slug,
      (SELECT COUNT(*) FROM lms_question qq WHERE qq.quiz_id = qz.id) as question_count
     FROM lms_quiz qz LEFT JOIN lms_course co ON co.id = qz.course_id
     ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY qz.id DESC`,
    params,
  );
  return c.json(rows);
});

router.get("/quizzes/:id", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id") ?? "";
  const quiz = await loadQuiz(id);
  if (!quiz) throw new AppError(404, "Quiz not found");
  const include = user.role === "instructor" || user.role === "admin";
  return c.json(stripCorrect(quiz, include));
});

router.post("/quizzes", authRequired, requireRole("instructor", "admin"), async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;
  const quizId = crypto.randomUUID();
  await query(
    "INSERT INTO lms_quiz (id, course_id, lesson_id, title, description, passing_score, time_limit_minutes, total_marks) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [quizId, d.course_id, d.lesson_id ?? null, d.title, d.description ?? null, d.passing_score, d.time_limit_minutes ?? null, d.total_marks ?? null],
  );
  for (const q of d.questions) {
    const qid = crypto.randomUUID();
    await query("INSERT INTO lms_question (id, quiz_id, question_text, question_type, marks, idx) VALUES (?, ?, ?, ?, ?, ?)", [qid, quizId, q.question_text, q.question_type, q.marks, q.idx]);
    for (const o of q.options) {
      await query("INSERT INTO lms_option (id, question_id, option_text, is_correct, idx) VALUES (?, ?, ?, ?, ?)", [crypto.randomUUID(), qid, o.option_text, o.is_correct ? 1 : 0, o.idx]);
    }
  }
  return c.json(await loadQuiz(quizId), 201);
});

router.post("/quizzes/:id/submit", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id") ?? "";
  const quiz = await loadQuiz(id);
  if (!quiz) throw new AppError(404, "Quiz not found");
  const body = await c.req.json().catch(() => ({}));
  const answers: Record<string, string | string[]> = body?.answers || {};
  let score = 0;
  let total = 0;
  for (const q of quiz.questions as any[]) {
    const marks = Number(q.marks || 1);
    total += marks;
    const correctIds = (q.options || []).filter((o: any) => Number(o.is_correct) === 1).map((o: any) => String(o.id));
    const raw = answers[String(q.id)] ?? answers[q.id];
    const selected = Array.isArray(raw) ? raw.map(String) : raw !== undefined && raw !== null ? [String(raw)] : [];
    let correct = false;
    if (q.question_type === "single" || q.question_type === "true_false") {
      correct = selected.length === 1 && correctIds.length === 1 && selected[0] === correctIds[0];
    } else {
      // multiple: all correct selected, no wrong
      correct = selected.length === correctIds.length && correctIds.every((cid: string) => selected.includes(cid));
    }
    if (correct) score += marks;
  }
  const percentage = total ? (score / total) * 100 : 0;
  const passed = percentage >= Number(quiz.passing_score || 0);
  const submissionId = crypto.randomUUID();
  await query(
    "INSERT INTO lms_quiz_submission (id, quiz_id, user_id, score, total_marks, passed, answers) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [submissionId, id, user.id, score, total, passed ? 1 : 0, JSON.stringify(answers)],
  );
  return c.json({ submission_id: submissionId, quiz_id: id, score, total, total_marks: total, passed, percentage: Math.round(percentage * 100) / 100 });
});

export default router;
