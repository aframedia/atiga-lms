import { Hono } from "hono";
import { z } from "zod";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { authRequired, requireRole, type AuthUser } from "../middleware/auth";
import { computeDiscount, couponUsability, getCouponByCode, roundMoney } from "../utils/coupon";

const router = new Hono<{ Variables: { user: AuthUser } }>();

const SELECT = `SELECT cp.*, c.title as course_title, u.name as created_by_name
  FROM lms_coupon cp
  LEFT JOIN lms_course c ON c.id = cp.course_id
  LEFT JOIN users u ON u.id = cp.created_by`;

function present(row: any) {
  return {
    id: row.id,
    code: row.code,
    discount_type: row.discount_type,
    discount_value: Number(row.discount_value),
    max_uses: row.max_uses,
    used_count: Number(row.used_count),
    valid_from: row.valid_from,
    valid_until: row.valid_until,
    course_id: row.course_id,
    course_title: row.course_title,
    is_active: Boolean(Number(row.is_active)),
    created_by: row.created_by,
    created_by_name: row.created_by_name,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

const codePattern = /^[A-Z0-9_-]+$/;

const createSchema = z.object({
  code: z.string().min(3).max(50),
  discount_type: z.enum(["percent", "fixed"]),
  discount_value: z.number().positive("discount_value must be greater than 0"),
  max_uses: z.number().int().positive().optional().nullable(),
  valid_from: z.string().optional().nullable(),
  valid_until: z.string().optional().nullable(),
  course_id: z.string().optional().nullable(),
}).refine(
  (d) => d.discount_type !== "percent" || d.discount_value <= 100,
  { message: "percent discount cannot exceed 100", path: ["discount_value"] },
).refine(
  (d) => !d.valid_from || !d.valid_until || new Date(d.valid_until).getTime() > new Date(d.valid_from).getTime(),
  { message: "valid_until must be after valid_from", path: ["valid_until"] },
);

async function checkCourseOwnership(courseId: string, user: AuthUser) {
  const course = await queryOne<any>("SELECT * FROM lms_course WHERE id = ?", [courseId]);
  if (!course) throw new AppError(404, "Course not found");
  if (user.role !== "admin" && String(course.instructor_id) !== String(user.id)) {
    throw new AppError(403, "You can only create coupons for your own courses");
  }
  return course;
}

router.get("/coupons", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const where = user.role === "admin"
    ? ""
    : "WHERE cp.created_by = ? OR cp.course_id IN (SELECT id FROM lms_course WHERE instructor_id = ?)";
  const params: any[] = user.role === "admin" ? [] : [user.id, user.id];
  const rows = await query<any>(`${SELECT} ${where} ORDER BY cp.created_at DESC`, params);
  return c.json(rows.map(present));
});

router.post("/coupons", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const body = await c.req.json().catch(() => ({}));
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;
  const code = d.code.trim().toUpperCase();
  if (!codePattern.test(code)) {
    throw new AppError(400, "code may only contain letters, digits, _ and -");
  }
  const existing = await getCouponByCode(code);
  if (existing) throw new AppError(409, "Coupon code already exists");
  if (d.course_id) await checkCourseOwnership(d.course_id, user);
  const id = crypto.randomUUID();
  await query(
    `INSERT INTO lms_coupon
      (id, code, discount_type, discount_value, max_uses, valid_from, valid_until, course_id, is_active, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    [id, code, d.discount_type, d.discount_value, d.max_uses ?? null, d.valid_from ?? null, d.valid_until ?? null, d.course_id ?? null, user.id],
  );
  const row = await queryOne<any>(`${SELECT} WHERE cp.id = ?`, [id]);
  return c.json(present(row), 201);
});

/** Validate a code against a course price. Never throws for a bad code —
 * it returns { valid: false, reason } instead. */
router.post("/coupons/validate", authRequired, async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = z
    .object({ code: z.string().min(1), course_id: z.string().min(1) })
    .safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const course = await queryOne<any>("SELECT * FROM lms_course WHERE id = ?", [parsed.data.course_id]);
  if (!course) throw new AppError(404, "Course not found");
  const price = roundMoney(Number(course.price));
  const coupon = await getCouponByCode(parsed.data.code);
  const check = couponUsability(coupon, parsed.data.course_id);
  if (!check.valid) return c.json({ valid: false, reason: check.reason });
  const discountAmount = computeDiscount(coupon, price);
  return c.json({
    valid: true,
    discount_type: coupon.discount_type,
    discount_value: Number(coupon.discount_value),
    discount_amount: discountAmount,
    final_amount: roundMoney(Math.max(0, price - discountAmount)),
    coupon_code: coupon.code,
  });
});

router.patch("/coupons/:id", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id") ?? "";
  const row = await queryOne<any>(`${SELECT} WHERE cp.id = ?`, [id]);
  if (!row) throw new AppError(404, "Coupon not found");
  if (user.role !== "admin" && String(row.created_by) !== String(user.id)) {
    throw new AppError(403, "Only the coupon creator or an admin can edit this coupon");
  }
  const body = await c.req.json().catch(() => ({}));
  const parsed = z
    .object({
      is_active: z.boolean().optional(),
      max_uses: z.number().int().positive().nullable().optional(),
      valid_from: z.string().nullable().optional(),
      valid_until: z.string().nullable().optional(),
      discount_type: z.enum(["percent", "fixed"]).optional(),
      discount_value: z.number().positive().optional(),
    })
    .safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;
  if (Number(row.used_count) > 0 && (d.discount_type !== undefined || d.discount_value !== undefined)) {
    throw new AppError(400, "Cannot change the discount of a coupon that has already been used");
  }
  if (d.discount_type === "percent" && d.discount_value !== undefined && d.discount_value > 100) {
    throw new AppError(400, "percent discount cannot exceed 100");
  }
  const from = d.valid_from !== undefined ? d.valid_from : row.valid_from;
  const until = d.valid_until !== undefined ? d.valid_until : row.valid_until;
  if (from && until && new Date(until).getTime() <= new Date(from).getTime()) {
    throw new AppError(400, "valid_until must be after valid_from");
  }
  const fields: string[] = [];
  const params: any[] = [];
  if (d.is_active !== undefined) { fields.push("is_active = ?"); params.push(d.is_active ? 1 : 0); }
  if (d.max_uses !== undefined) { fields.push("max_uses = ?"); params.push(d.max_uses); }
  if (d.valid_from !== undefined) { fields.push("valid_from = ?"); params.push(d.valid_from); }
  if (d.valid_until !== undefined) { fields.push("valid_until = ?"); params.push(d.valid_until); }
  if (d.discount_type !== undefined) { fields.push("discount_type = ?"); params.push(d.discount_type); }
  if (d.discount_value !== undefined) { fields.push("discount_value = ?"); params.push(d.discount_value); }
  if (!fields.length) throw new AppError(400, "Nothing to update");
  await query(`UPDATE lms_coupon SET ${fields.join(", ")} WHERE id = ?`, [...params, id]);
  const updated = await queryOne<any>(`${SELECT} WHERE cp.id = ?`, [id]);
  return c.json(present(updated));
});

router.delete("/coupons/:id", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id") ?? "";
  const row = await queryOne<any>("SELECT * FROM lms_coupon WHERE id = ?", [id]);
  if (!row) throw new AppError(404, "Coupon not found");
  if (user.role !== "admin" && String(row.created_by) !== String(user.id)) {
    throw new AppError(403, "Only the coupon creator or an admin can delete this coupon");
  }
  if (Number(row.used_count) > 0) {
    throw new AppError(400, "Cannot delete a coupon that has already been used");
  }
  await query("DELETE FROM lms_coupon WHERE id = ?", [id]);
  return c.json({ ok: true });
});

export default router;
