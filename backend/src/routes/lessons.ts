import { Hono } from "hono";
import { z } from "zod";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { slugify } from "../utils/slug";
import { authRequired, requireRole, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

const schema = z.object({
  title: z.string().min(1),
  slug: z.string().optional(),
  content: z.string().optional().nullable(),
  type: z.enum(["video", "text", "quiz", "assignment"]).optional().default("text"),
  video_url: z.string().optional().nullable(),
  duration_minutes: z.number().int().optional().nullable(),
  idx: z.number().int().optional().default(0),
  is_preview: z.boolean().optional().default(false),
});

async function checkChapterAccess(chapterId: string, user: AuthUser) {
  const ch = await queryOne<any>("SELECT * FROM course_chapter WHERE id = ?", [chapterId]);
  if (!ch) throw new AppError(404, "Chapter not found");
  const course = await queryOne<any>("SELECT * FROM lms_course WHERE id = ?", [ch.course_id]);
  if (!course) throw new AppError(404, "Course not found");
  if (user.role !== "admin" && String(course.instructor_id) !== String(user.id)) throw new AppError(403, "Only the course instructor or an admin can manage lessons");
  return { ch, course };
}

router.get("/chapters/:chapterId/lessons", async (c) => {
  const chapterId = c.req.param("chapterId");
  return c.json(await query<any>("SELECT * FROM course_lesson WHERE chapter_id = ? ORDER BY idx ASC, id ASC", [chapterId]));
});

router.get("/lessons/:id", async (c) => {
  const id = c.req.param("id");
  const row = await queryOne<any>("SELECT * FROM course_lesson WHERE id = ?", [id]);
  if (!row) throw new AppError(404, "Lesson not found");
  return c.json(row);
});

router.post("/chapters/:chapterId/lessons", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const chapterId = c.req.param("chapterId") ?? "";
  const { ch, course } = await checkChapterAccess(chapterId, user);
  void ch;
  const body = await c.req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;
  const slug = d.slug ? slugify(d.slug) : slugify(d.title);
  const id = crypto.randomUUID();
  await query(
    "INSERT INTO course_lesson (id, chapter_id, course_id, title, slug, content, type, video_url, duration_minutes, idx, is_preview) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [id, chapterId, course.id, d.title, slug, d.content ?? null, d.type, d.video_url ?? null, d.duration_minutes ?? 0, d.idx, d.is_preview ? 1 : 0],
  );
  return c.json(await queryOne<any>("SELECT * FROM course_lesson WHERE id = ?", [id]), 201);
});

router.patch("/lessons/:id", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id");
  const lesson = await queryOne<any>("SELECT * FROM course_lesson WHERE id = ?", [id]);
  if (!lesson) throw new AppError(404, "Lesson not found");
  await checkChapterAccess(lesson.chapter_id, user);
  const body = await c.req.json().catch(() => ({}));
  const parsed = schema.partial().safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d: any = parsed.data;
  const fields: string[] = []; const params: any[] = [];
  for (const [k, v] of Object.entries(d)) {
    if (v === undefined) continue;
    if (k === "slug") { fields.push("slug = ?"); params.push(slugify(String(v))); }
    else if (k === "is_preview") { fields.push("is_preview = ?"); params.push(v ? 1 : 0); }
    else if (k === "duration_minutes") { fields.push("duration_minutes = ?"); params.push(v ?? 0); }
    else { fields.push(`${k} = ?`); params.push(v); }
  }
  if (fields.length) await query(`UPDATE course_lesson SET ${fields.join(", ")} WHERE id = ?`, [...params, id]);
  return c.json(await queryOne<any>("SELECT * FROM course_lesson WHERE id = ?", [id]));
});

router.delete("/lessons/:id", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id");
  const lesson = await queryOne<any>("SELECT * FROM course_lesson WHERE id = ?", [id]);
  if (!lesson) throw new AppError(404, "Lesson not found");
  await checkChapterAccess(lesson.chapter_id, user);
  await query("DELETE FROM course_lesson WHERE id = ?", [id]);
  return c.json({ ok: true });
});

router.post("/lessons/:id/complete", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id");
  const lesson = await queryOne<any>("SELECT * FROM course_lesson WHERE id = ?", [id]);
  if (!lesson) throw new AppError(404, "Lesson not found");
  const courseId = lesson.course_id;
  // auto-enroll if not enrolled
  await query("INSERT IGNORE INTO lms_enrollment (user_id, course_id, status) VALUES (?, ?, 'enrolled')", [user.id, courseId]);
  await query(
    "INSERT INTO lms_course_progress (user_id, course_id, lesson_id, completed, completed_at) VALUES (?, ?, ?, 1, NOW()) ON DUPLICATE KEY UPDATE completed = 1, completed_at = NOW()",
    [user.id, courseId, id],
  );
  const totalRow = await queryOne<any>("SELECT COUNT(*) as total FROM course_lesson WHERE course_id = ?", [courseId]);
  const doneRow = await queryOne<any>("SELECT COUNT(*) as done FROM lms_course_progress WHERE user_id = ? AND course_id = ? AND completed = 1", [user.id, courseId]);
  const total = Number(totalRow?.total || 0);
  const done = Number(doneRow?.done || 0);
  const percent = total ? Math.round((done / total) * 100) : 0;
  const progress = await queryOne<any>("SELECT * FROM lms_course_progress WHERE user_id = ? AND lesson_id = ?", [user.id, id]);
  return c.json({ progress, course_id: courseId, total_lessons: total, completed_lessons: done, percent });
});

export default router;
