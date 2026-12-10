import { Hono } from "hono";
import { z } from "zod";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { parsePage, pageMeta } from "../utils/pagination";
import { slugify } from "../utils/slug";
import { authRequired, requireRole, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

const courseSchema = z.object({
  title: z.string().min(1),
  slug: z.string().optional(),
  short_introduction: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  category_id: z.number().int().optional().nullable(),
  price: z.number().optional().default(0),
  is_paid: z.boolean().optional().default(false),
  status: z.enum(["draft", "published", "archived"]).optional().default("draft"),
  image: z.string().optional().nullable(),
  video_link: z.string().optional().nullable(),
  featured: z.boolean().optional().default(false),
});

router.get("/", async (c) => {
  const q = c.req.query();
  const { page, limit, offset } = parsePage(q as any);
  const where: string[] = [];
  const params: any[] = [];
  if (q.status) { where.push("c.status = ?"); params.push(q.status); }
  else { where.push("c.status = 'published'"); }
  if (q.category) { where.push("(cat.slug = ? OR cat.id = ?)"); params.push(q.category, Number(q.category) || 0); }
  if (q.instructor) { where.push("c.instructor_id = ?"); params.push(q.instructor); }
  if (q.featured === "true" || q.featured === "1") { where.push("c.featured = 1"); }
  if (q.search) { where.push("(c.title LIKE ? OR c.description LIKE ?)"); params.push(`%${q.search}%`, `%${q.search}%`); }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const totalRow = await queryOne<any>(`SELECT COUNT(*) as total FROM lms_course c LEFT JOIN lms_category cat ON cat.id = c.category_id ${whereSql}`, params);
  const rows = await query<any>(
    `SELECT c.*, cat.name as category_name, u.name as instructor_name,
      (SELECT COUNT(*) FROM course_chapter ch WHERE ch.course_id = c.id) as chapter_count,
      (SELECT COUNT(*) FROM course_lesson l WHERE l.course_id = c.id) as lesson_count
     FROM lms_course c
     LEFT JOIN lms_category cat ON cat.id = c.category_id
     LEFT JOIN users u ON u.id = c.instructor_id
     ${whereSql} ORDER BY c.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );
  return c.json({ data: rows, ...pageMeta(page, limit, Number(totalRow?.total || 0)) });
});

router.get("/mine", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const where = user.role === "admin" ? "" : "WHERE c.instructor_id = ?";
  const params: any[] = user.role === "admin" ? [] : [user.id];
  const rows = await query<any>(
    `SELECT c.*, cat.name as category_name, u.name as instructor_name,
      (SELECT COUNT(*) FROM course_chapter ch WHERE ch.course_id = c.id) as chapter_count,
      (SELECT COUNT(*) FROM course_lesson l WHERE l.course_id = c.id) as lesson_count
     FROM lms_course c
     LEFT JOIN lms_category cat ON cat.id = c.category_id
     LEFT JOIN users u ON u.id = c.instructor_id
     ${where} ORDER BY c.created_at DESC, c.id DESC`,
    params,
  );
  return c.json({ data: rows });
});

router.get("/:idOrSlug", async (c) => {
  const key = c.req.param("idOrSlug");
  const course = await queryOne<any>(
    `SELECT c.*, cat.name as category_name, u.name as instructor_name,
      (SELECT COUNT(*) FROM course_chapter ch WHERE ch.course_id = c.id) as chapter_count,
      (SELECT COUNT(*) FROM course_lesson l WHERE l.course_id = c.id) as lesson_count
     FROM lms_course c LEFT JOIN lms_category cat ON cat.id = c.category_id LEFT JOIN users u ON u.id = c.instructor_id
     WHERE c.id = ? OR c.slug = ?`,
    [key, key],
  );
  if (!course) throw new AppError(404, "Course not found");
  const chapters = await query<any>("SELECT * FROM course_chapter WHERE course_id = ? ORDER BY idx ASC, id ASC", [course.id]);
  for (const ch of chapters) {
    ch.lessons = await query<any>("SELECT * FROM course_lesson WHERE chapter_id = ? ORDER BY idx ASC, id ASC", [ch.id]);
  }
  return c.json({ ...course, chapters });
});

router.post("/", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const body = await c.req.json().catch(() => ({}));
  const parsed = courseSchema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;
  const slug = d.slug ? slugify(d.slug) : slugify(d.title);
  const id = crypto.randomUUID();
  await query(
    "INSERT INTO lms_course (id, title, slug, short_introduction, description, category_id, instructor_id, price, is_paid, status, image, video_link, featured) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [id, d.title, slug, d.short_introduction ?? null, d.description ?? null, d.category_id ?? null, user.id, d.price, d.is_paid ? 1 : 0, d.status, d.image ?? null, d.video_link ?? null, d.featured ? 1 : 0],
  );
  const course = await queryOne<any>("SELECT * FROM lms_course WHERE id = ?", [id]);
  return c.json(course, 201);
});

router.patch("/:id", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id");
  const existing = await queryOne<any>("SELECT * FROM lms_course WHERE id = ?", [id]);
  if (!existing) throw new AppError(404, "Course not found");
  if (user.role !== "admin" && String(existing.instructor_id) !== String(user.id)) throw new AppError(403, "Only the course instructor or an admin can edit this course");
  const body = await c.req.json().catch(() => ({}));
  const parsed = courseSchema.partial().safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d: any = parsed.data;
  const fields: string[] = [];
  const params: any[] = [];
  for (const [k, v] of Object.entries(d)) {
    if (v === undefined) continue;
    if (k === "is_paid" || k === "featured") { fields.push(`${k} = ?`); params.push(v ? 1 : 0); }
    else if (k === "slug") { fields.push("slug = ?"); params.push(slugify(String(v))); }
    else { fields.push(`${k} = ?`); params.push(v); }
  }
  if (!fields.length) return c.json(existing);
  await query(`UPDATE lms_course SET ${fields.join(", ")} WHERE id = ?`, [...params, id]);
  const course = await queryOne<any>("SELECT * FROM lms_course WHERE id = ?", [id]);
  return c.json(course);
});

router.delete("/:id", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id");
  const existing = await queryOne<any>("SELECT * FROM lms_course WHERE id = ?", [id]);
  if (!existing) throw new AppError(404, "Course not found");
  if (user.role !== "admin" && String(existing.instructor_id) !== String(user.id)) throw new AppError(403, "Only the course instructor or an admin can delete this course");
  if (existing.status === "published") {
    const enrolled = await queryOne<any>("SELECT COUNT(*) as n FROM lms_enrollment WHERE course_id = ? AND status != 'dropped'", [id]);
    if (Number(enrolled?.n || 0) > 0 && user.role !== "admin") throw new AppError(400, "Cannot delete a published course with enrollments");
  }
  await query("DELETE FROM lms_course WHERE id = ?", [id]);
  return c.json({ ok: true });
});

router.post("/:id/publish", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id");
  const existing = await queryOne<any>("SELECT * FROM lms_course WHERE id = ?", [id]);
  if (!existing) throw new AppError(404, "Course not found");
  if (user.role !== "admin" && String(existing.instructor_id) !== String(user.id)) throw new AppError(403, "Only the course instructor or an admin can publish this course");
  await query("UPDATE lms_course SET status = 'published' WHERE id = ?", [id]);
  const course = await queryOne<any>("SELECT * FROM lms_course WHERE id = ?", [id]);
  return c.json(course);
});

router.post("/:id/unpublish", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id");
  const existing = await queryOne<any>("SELECT * FROM lms_course WHERE id = ?", [id]);
  if (!existing) throw new AppError(404, "Course not found");
  if (user.role !== "admin" && String(existing.instructor_id) !== String(user.id)) throw new AppError(403, "Only the course instructor or an admin can unpublish this course");
  await query("UPDATE lms_course SET status = 'draft' WHERE id = ?", [id]);
  const course = await queryOne<any>("SELECT * FROM lms_course WHERE id = ?", [id]);
  return c.json(course);
});

const reorderSchema = z.object({
  chapters: z.array(z.object({ id: z.string(), idx: z.number().int() })).optional(),
  lessons: z.array(z.object({ id: z.string(), idx: z.number().int() })).optional(),
});

router.post("/:courseId/reorder", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const courseId = c.req.param("courseId");
  const course = await queryOne<any>("SELECT * FROM lms_course WHERE id = ?", [courseId]);
  if (!course) throw new AppError(404, "Course not found");
  if (user.role !== "admin" && String(course.instructor_id) !== String(user.id)) throw new AppError(403, "Only the course instructor or an admin can reorder this course");
  const body = await c.req.json().catch(() => ({}));
  const parsed = reorderSchema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  // Validate every id belongs to this course before updating anything.
  for (const ch of parsed.data.chapters ?? []) {
    const row = await queryOne<any>("SELECT id FROM course_chapter WHERE id = ? AND course_id = ?", [ch.id, courseId]);
    if (!row) throw new AppError(400, `Chapter ${ch.id} does not belong to this course`);
  }
  for (const ls of parsed.data.lessons ?? []) {
    const row = await queryOne<any>("SELECT id FROM course_lesson WHERE id = ? AND course_id = ?", [ls.id, courseId]);
    if (!row) throw new AppError(400, `Lesson ${ls.id} does not belong to this course`);
  }
  for (const ch of parsed.data.chapters ?? []) {
    await query("UPDATE course_chapter SET idx = ? WHERE id = ?", [ch.idx, ch.id]);
  }
  for (const ls of parsed.data.lessons ?? []) {
    await query("UPDATE course_lesson SET idx = ? WHERE id = ?", [ls.idx, ls.id]);
  }
  const chapters = await query<any>("SELECT * FROM course_chapter WHERE course_id = ? ORDER BY idx ASC, id ASC", [courseId]);
  for (const ch of chapters) {
    ch.lessons = await query<any>("SELECT * FROM course_lesson WHERE chapter_id = ? ORDER BY idx ASC, id ASC", [ch.id]);
  }
  return c.json({ ...course, chapters });
});

export default router;
