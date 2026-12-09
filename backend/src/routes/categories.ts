import { Hono } from "hono";
import { z } from "zod";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { slugify } from "../utils/slug";
import { authRequired, requireRole, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

router.get("/categories", async (c) => {
  return c.json(await query<any>(
    "SELECT cat.*, (SELECT COUNT(*) FROM lms_course co WHERE co.category_id = cat.id) as course_count FROM lms_category cat ORDER BY cat.name ASC",
  ));
});

router.post("/categories", authRequired, requireRole("admin"), async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = z.object({ name: z.string().min(1), slug: z.string().optional(), description: z.string().optional().nullable() }).safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const slug = parsed.data.slug ? slugify(parsed.data.slug) : slugify(parsed.data.name);
  const result: any = await query("INSERT INTO lms_category (name, slug, description) VALUES (?, ?, ?)", [parsed.data.name, slug, parsed.data.description ?? null]);
  return c.json(await queryOne<any>("SELECT * FROM lms_category WHERE id = ?", [result.insertId]), 201);
});

export default router;
