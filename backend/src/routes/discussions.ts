import { Hono } from "hono";
import { z } from "zod";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { authRequired, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

const SELECT = `SELECT d.*, u.name as user_name, u.role as user_role
  FROM lms_discussion d JOIN users u ON u.id = d.user_id`;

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

/** The caller may read/post in a lesson discussion when they teach the
 * course, are an admin, or are enrolled in the course. */
async function checkLessonAccess(lesson: any, user: AuthUser) {
  if (user.role === "admin") return;
  if (String(lesson.course_instructor_id) === String(user.id)) return;
  const enrolled = await queryOne<any>(
    "SELECT id FROM lms_enrollment WHERE user_id = ? AND course_id = ? AND status != 'dropped'",
    [user.id, lesson.course_id],
  );
  if (enrolled) return;
  throw new AppError(403, "You must be enrolled in this course to join its lesson discussions");
}

function present(row: any) {
  return {
    id: row.id,
    lesson_id: row.lesson_id,
    user_id: row.user_id,
    user_name: row.user_name,
    user_role: row.user_role,
    parent_id: row.parent_id,
    content: row.content,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/** Nest one level of replies under their parents, chronological order. */
function nest(rows: any[]) {
  const top: any[] = [];
  const byId = new Map<string, any>();
  for (const row of rows) {
    const item = { ...present(row), replies: [] };
    byId.set(String(item.id), item);
  }
  for (const item of byId.values()) {
    if (item.parent_id && byId.has(String(item.parent_id))) {
      byId.get(String(item.parent_id)).replies.push(item);
    } else {
      top.push(item);
    }
  }
  return top;
}

router.get("/lessons/:lessonId/discussions", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const lesson = await getLesson(c.req.param("lessonId") ?? "");
  await checkLessonAccess(lesson, user);
  const rows = await query<any>(`${SELECT} WHERE d.lesson_id = ? ORDER BY d.created_at ASC, d.id ASC`, [lesson.id]);
  return c.json(nest(rows));
});

router.post("/lessons/:lessonId/discussions", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const lesson = await getLesson(c.req.param("lessonId") ?? "");
  await checkLessonAccess(lesson, user);
  const body = await c.req.json().catch(() => ({}));
  const parsed = z
    .object({
      content: z.string().min(1, "content is required").max(5000, "content is too long"),
      parent_id: z.string().optional().nullable(),
    })
    .safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;
  if (d.parent_id) {
    const parent = await queryOne<any>("SELECT * FROM lms_discussion WHERE id = ?", [d.parent_id]);
    if (!parent) throw new AppError(404, "Parent comment not found");
    if (String(parent.lesson_id) !== String(lesson.id)) throw new AppError(400, "Parent comment belongs to a different lesson");
    if (parent.parent_id) throw new AppError(400, "Replies cannot be nested deeper than one level");
  }
  const id = crypto.randomUUID();
  await query(
    "INSERT INTO lms_discussion (id, lesson_id, user_id, parent_id, content) VALUES (?, ?, ?, ?, ?)",
    [id, lesson.id, user.id, d.parent_id ?? null, d.content],
  );
  const row = await queryOne<any>(`${SELECT} WHERE d.id = ?`, [id]);
  return c.json({ ...present(row), replies: [] }, 201);
});

router.patch("/discussions/:id", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id");
  const row = await queryOne<any>(`${SELECT} WHERE d.id = ?`, [id]);
  if (!row) throw new AppError(404, "Comment not found");
  if (user.role !== "admin" && String(row.user_id) !== String(user.id)) {
    throw new AppError(403, "Only the author or an admin can edit this comment");
  }
  const body = await c.req.json().catch(() => ({}));
  const parsed = z
    .object({ content: z.string().min(1, "content is required").max(5000, "content is too long") })
    .safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  await query("UPDATE lms_discussion SET content = ? WHERE id = ?", [parsed.data.content, id]);
  const updated = await queryOne<any>(`${SELECT} WHERE d.id = ?`, [id]);
  return c.json(present(updated));
});

router.delete("/discussions/:id", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id");
  const row = await queryOne<any>(
    `SELECT d.*, l.course_id, co.instructor_id as course_instructor_id
     FROM lms_discussion d
     LEFT JOIN course_lesson l ON l.id = d.lesson_id
     LEFT JOIN lms_course co ON co.id = l.course_id
     WHERE d.id = ?`,
    [id],
  );
  if (!row) throw new AppError(404, "Comment not found");
  const isAuthor = String(row.user_id) === String(user.id);
  const isInstructor = String(row.course_instructor_id) === String(user.id);
  if (!isAuthor && !isInstructor && user.role !== "admin") {
    throw new AppError(403, "Only the author, the course instructor, or an admin can delete this comment");
  }
  await query("DELETE FROM lms_discussion WHERE id = ?", [id]);
  return c.json({ ok: true });
});

export default router;
