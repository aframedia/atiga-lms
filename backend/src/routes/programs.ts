import { Hono } from "hono";
import { z } from "zod";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { slugify } from "../utils/slug";
import { authRequired, requireRole, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

router.get("/programs", async (c) => {
  const rows = await query<any>("SELECT p.*, (SELECT COUNT(*) FROM lms_program_course pc WHERE pc.program_id = p.id) as course_count FROM lms_program p ORDER BY p.id DESC");
  return c.json(rows);
});

router.get("/programs/:slug", async (c) => {
  const slug = c.req.param("slug");
  const program = await queryOne<any>("SELECT * FROM lms_program WHERE slug = ? OR id = ?", [slug, slug]);
  if (!program) throw new AppError(404, "Program not found");
  const courses = await query<any>(
    "SELECT c.*, pc.idx FROM lms_program_course pc JOIN lms_course c ON c.id = pc.course_id WHERE pc.program_id = ? ORDER BY pc.idx ASC, pc.id ASC",
    [program.id],
  );
  return c.json({ ...program, courses });
});

router.post("/programs", authRequired, requireRole("admin"), async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = z.object({ title: z.string().min(1), slug: z.string().optional(), description: z.string().optional().nullable(), status: z.string().optional().default("draft") }).safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const slug = parsed.data.slug ? slugify(parsed.data.slug) : slugify(parsed.data.title);
  const id = crypto.randomUUID();
  await query("INSERT INTO lms_program (id, title, slug, description, status) VALUES (?, ?, ?, ?, ?)", [id, parsed.data.title, slug, parsed.data.description ?? null, parsed.data.status]);
  return c.json(await queryOne<any>("SELECT * FROM lms_program WHERE id = ?", [id]), 201);
});

router.post("/programs/:id/courses", authRequired, requireRole("admin"), async (c) => {
  const id = c.req.param("id");
  const program = await queryOne("SELECT id FROM lms_program WHERE id = ?", [id]);
  if (!program) throw new AppError(404, "Program not found");
  const body = await c.req.json().catch(() => ({}));
  const parsed = z.object({ course_id: z.string().min(1), idx: z.number().int().optional().default(0) }).safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const course = await queryOne("SELECT id FROM lms_course WHERE id = ?", [parsed.data.course_id]);
  if (!course) throw new AppError(404, "Course not found");
  const linkId = crypto.randomUUID();
  await query("INSERT INTO lms_program_course (id, program_id, course_id, idx) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE idx = VALUES(idx)", [linkId, id, parsed.data.course_id, parsed.data.idx]);
  return c.json(await queryOne<any>("SELECT * FROM lms_program_course WHERE program_id = ? AND course_id = ?", [id, parsed.data.course_id]), 201);
});

export default router;
