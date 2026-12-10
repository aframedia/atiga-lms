import { Hono } from "hono";
import { z } from "zod";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { authRequired, requireRole, type AuthUser } from "../middleware/auth";
import { summarize, generateQuizQuestions } from "../utils/ai";

const router = new Hono<{ Variables: { user: AuthUser } }>();

const MODEL = "offline-extractive-v1";

/** Load a lesson with its course; 404 when the lesson does not exist. */
async function getLesson(lessonId: string) {
  const lesson = await queryOne<any>(
    `SELECT l.*, co.instructor_id as course_instructor_id
     FROM course_lesson l LEFT JOIN lms_course co ON co.id = l.course_id
     WHERE l.id = ?`,
    [lessonId],
  );
  if (!lesson) throw new AppError(404, "Lesson not found");
  return lesson;
}

/** The caller may use AI features on a lesson when they teach the course,
 * are an admin, or are enrolled in the course. */
async function checkLessonAccess(lesson: any, user: AuthUser) {
  if (user.role === "admin") return;
  if (String(lesson.course_instructor_id) === String(user.id)) return;
  const enrolled = await queryOne<any>(
    "SELECT id FROM lms_enrollment WHERE user_id = ? AND course_id = ? AND status != 'dropped'",
    [user.id, lesson.course_id],
  );
  if (enrolled) return;
  throw new AppError(403, "You must be enrolled in this course to use its AI features");
}

function requireContent(lesson: any) {
  const content = (lesson.content || "").trim();
  if (!content) throw new AppError(400, "Lesson ini belum memiliki konten, jadi AI tidak bisa membuat ringkasan atau kuis.");
  return content;
}

function parseKeyPoints(row: any): string[] {
  if (!row.key_points) return [];
  try {
    const parsed = typeof row.key_points === "string" ? JSON.parse(row.key_points) : row.key_points;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function presentSummary(row: any, cached: boolean) {
  return {
    lesson_id: row.lesson_id,
    summary: row.summary,
    key_points: parseKeyPoints(row),
    model: row.model || MODEL,
    generated_at: row.generated_at,
    cached,
  };
}

async function buildAndSaveSummary(lesson: any) {
  const content = requireContent(lesson);
  const result = summarize(content, 3);
  if (!result) throw new AppError(400, "Lesson ini belum memiliki konten, jadi AI tidak bisa membuat ringkasan.");
  await query(
    `INSERT INTO lms_ai_summary (lesson_id, summary, key_points, model)
     VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE summary = VALUES(summary), key_points = VALUES(key_points), model = VALUES(model), generated_at = NOW()`,
    [lesson.id, result.summary, JSON.stringify(result.keyPoints), MODEL],
  );
  const row = await queryOne<any>("SELECT * FROM lms_ai_summary WHERE lesson_id = ?", [lesson.id]);
  return presentSummary(row, false);
}

router.get("/lessons/:lessonId/ai-summary", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const lesson = await getLesson(c.req.param("lessonId") ?? "");
  await checkLessonAccess(lesson, user);
  requireContent(lesson);
  const cached = await queryOne<any>("SELECT * FROM lms_ai_summary WHERE lesson_id = ?", [lesson.id]);
  if (cached) return c.json(presentSummary(cached, true));
  return c.json(await buildAndSaveSummary(lesson));
});

router.post("/lessons/:lessonId/ai-summary", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const lesson = await getLesson(c.req.param("lessonId") ?? "");
  await checkLessonAccess(lesson, user);
  return c.json(await buildAndSaveSummary(lesson));
});

const aiQuizSchema = z.object({
  num_questions: z.number().int().min(1).max(5).optional().default(5),
  save: z.boolean().optional().default(false),
  passing_score: z.number().int().min(0).max(100).optional().default(50),
});

router.post("/lessons/:lessonId/ai-quiz", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const lesson = await getLesson(c.req.param("lessonId") ?? "");
  await checkLessonAccess(lesson, user);
  requireContent(lesson);
  const body = await c.req.json().catch(() => ({}));
  const parsed = aiQuizSchema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const { num_questions, save, passing_score } = parsed.data;
  const siblings = await query<any>(
    "SELECT title, content FROM course_lesson WHERE course_id = ? AND id != ? ORDER BY idx ASC",
    [lesson.course_id, lesson.id],
  );
  const { questions, reason } = generateQuizQuestions(
    { title: lesson.title, content: lesson.content },
    siblings,
    num_questions,
  );
  if (questions.length === 0) throw new AppError(400, reason || "Tidak ada soal yang bisa dibuat dari lesson ini.");
  if (!save) return c.json({ lesson_id: lesson.id, saved: false, count: questions.length, questions });

  const quizId = crypto.randomUUID();
  await query(
    `INSERT INTO lms_quiz (id, course_id, lesson_id, title, description, passing_score, total_marks, is_ai_generated)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      quizId,
      lesson.course_id,
      lesson.id,
      `Kuis AI: ${lesson.title}`,
      "Dibuat otomatis oleh AI offline dari lesson ini",
      passing_score,
      questions.length,
    ],
  );
  for (let qi = 0; qi < questions.length; qi++) {
    const q = questions[qi];
    const qid = crypto.randomUUID();
    await query(
      "INSERT INTO lms_question (id, quiz_id, question_text, question_type, marks, idx) VALUES (?, ?, ?, ?, ?, ?)",
      [qid, quizId, q.question_text, q.question_type, 1, qi],
    );
    for (let oi = 0; oi < q.options.length; oi++) {
      const o = q.options[oi];
      await query(
        "INSERT INTO lms_option (id, question_id, option_text, is_correct, idx) VALUES (?, ?, ?, ?, ?)",
        [crypto.randomUUID(), qid, o.option_text, o.is_correct ? 1 : 0, oi],
      );
    }
  }
  const quiz = await queryOne<any>("SELECT * FROM lms_quiz WHERE id = ?", [quizId]);
  const qs = await query<any>("SELECT * FROM lms_question WHERE quiz_id = ? ORDER BY idx ASC", [quizId]);
  for (const q of qs) {
    q.options = await query<any>("SELECT * FROM lms_option WHERE question_id = ? ORDER BY idx ASC", [q.id]);
  }
  return c.json({ ...quiz, questions: qs, saved: true, count: qs.length }, 201);
});

router.get("/lessons/:lessonId/ai-quizzes", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const lesson = await getLesson(c.req.param("lessonId") ?? "");
  await checkLessonAccess(lesson, user);
  const rows = await query<any>(
    `SELECT qz.*, (SELECT COUNT(*) FROM lms_question qq WHERE qq.quiz_id = qz.id) as question_count
     FROM lms_quiz qz WHERE qz.lesson_id = ? AND qz.is_ai_generated = 1 ORDER BY qz.created_at DESC`,
    [lesson.id],
  );
  return c.json(rows);
});

export default router;
