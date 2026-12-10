import { Hono } from "hono";
import { z } from "zod";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { authRequired, requireRole, type AuthUser } from "../middleware/auth";
import { computeDiscount, couponUsability, getCouponByCode, roundMoney } from "../utils/coupon";

const router = new Hono<{ Variables: { user: AuthUser } }>();

const PAYMENT_METHODS = ["mock_qris", "mock_card", "manual_transfer"] as const;

const SELECT = `SELECT p.*, c.title as course_title, c.slug as course_slug,
    u.name as student_name, u.email as student_email,
    co.code as coupon_code
  FROM lms_payment p
  JOIN lms_course c ON c.id = p.course_id
  JOIN users u ON u.id = p.user_id
  LEFT JOIN lms_coupon co ON co.id = p.coupon_id`;

function present(row: any) {
  return {
    id: row.id,
    user_id: row.user_id,
    course_id: row.course_id,
    coupon_id: row.coupon_id,
    amount: Number(row.amount),
    discount_amount: Number(row.discount_amount),
    final_amount: Number(row.final_amount),
    currency: row.currency,
    status: row.status,
    payment_method: row.payment_method,
    reference_code: row.reference_code,
    paid_at: row.paid_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    course_title: row.course_title,
    course_slug: row.course_slug,
    student_name: row.student_name,
    student_email: row.student_email,
    coupon_code: row.coupon_code,
  };
}

async function getCourse(courseId: string) {
  const course = await queryOne<any>("SELECT * FROM lms_course WHERE id = ?", [courseId]);
  if (!course) throw new AppError(404, "Course not found");
  return course;
}

function isPaidCourse(course: any): boolean {
  return Boolean(Number(course.is_paid)) && Number(course.price) > 0;
}

async function hasCompletedPayment(userId: string, courseId: string) {
  const row = await queryOne<any>(
    "SELECT id FROM lms_payment WHERE user_id = ? AND course_id = ? AND status = 'completed'",
    [userId, courseId],
  );
  return Boolean(row);
}

function generateReference(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let suffix = "";
  for (let i = 0; i < 10; i++) suffix += chars[Math.floor(Math.random() * chars.length)];
  return `PAY-${suffix}`;
}

async function enrollUser(userId: string, courseId: string): Promise<boolean> {
  const existing = await queryOne<any>(
    "SELECT * FROM lms_enrollment WHERE user_id = ? AND course_id = ?",
    [userId, courseId],
  );
  if (existing && existing.status !== "dropped") return false;
  if (existing) {
    await query("UPDATE lms_enrollment SET status = 'enrolled' WHERE id = ?", [existing.id]);
    return true;
  }
  await query(
    "INSERT INTO lms_enrollment (id, user_id, course_id, batch_id, status) VALUES (?, ?, ?, NULL, 'enrolled')",
    [crypto.randomUUID(), userId, courseId],
  );
  return true;
}

/** Create (or reuse) a pending checkout for a paid course. */
router.post("/courses/:courseId/checkout", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const courseId = c.req.param("courseId") ?? "";
  const course = await getCourse(courseId);
  if (!isPaidCourse(course)) {
    throw new AppError(400, "This course is free — enroll directly");
  }
  const enrolled = await queryOne<any>(
    "SELECT id FROM lms_enrollment WHERE user_id = ? AND course_id = ? AND status != 'dropped'",
    [user.id, courseId],
  );
  if (enrolled) throw new AppError(409, "Already enrolled in this course");
  if (await hasCompletedPayment(user.id, courseId)) {
    throw new AppError(409, "This course has already been paid for");
  }

  const body = await c.req.json().catch(() => ({}));
  const parsed = z
    .object({
      coupon_code: z.string().optional().nullable(),
      payment_method: z.enum(PAYMENT_METHODS).optional().default("mock_qris"),
    })
    .safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;

  const price = roundMoney(Number(course.price));
  let coupon: any = null;
  let discount = 0;
  if (d.coupon_code) {
    coupon = await getCouponByCode(d.coupon_code);
    const check = couponUsability(coupon, courseId);
    if (!check.valid) throw new AppError(400, check.reason || "Invalid coupon");
    discount = computeDiscount(coupon, price);
  }
  const finalAmount = roundMoney(Math.max(0, price - discount));

  // A pending checkout for the same user+course is reused, not duplicated.
  const existing = await queryOne<any>(
    `${SELECT} WHERE p.user_id = ? AND p.course_id = ? AND p.status = 'pending' ORDER BY p.created_at DESC`,
    [user.id, courseId],
  );
  if (existing) return c.json(present(existing), 200);

  let reference = generateReference();
  for (let attempt = 0; attempt < 5; attempt++) {
    const clash = await queryOne<any>("SELECT id FROM lms_payment WHERE reference_code = ?", [reference]);
    if (!clash) break;
    reference = generateReference();
  }
  const id = crypto.randomUUID();
  await query(
    `INSERT INTO lms_payment
      (id, user_id, course_id, coupon_id, amount, discount_amount, final_amount,
       currency, status, payment_method, reference_code)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'IDR', 'pending', ?, ?)`,
    [id, user.id, courseId, coupon ? coupon.id : null, price, discount, finalAmount, d.payment_method, reference],
  );
  const row = await queryOne<any>(`${SELECT} WHERE p.id = ?`, [id]);
  return c.json(present(row), 201);
});

/** Mock payment simulation: completes a pending payment and enrolls the user.
 * Idempotent — paying an already-completed payment returns it unchanged. */
router.post("/payments/:id/pay", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id") ?? "";
  const row = await queryOne<any>(`${SELECT} WHERE p.id = ?`, [id]);
  if (!row) throw new AppError(404, "Payment not found");
  if (user.role !== "admin" && String(row.user_id) !== String(user.id)) {
    throw new AppError(403, "Only the payer or an admin can complete this payment");
  }
  if (row.status === "completed") {
    return c.json({ ...present(row), enrolled: true });
  }
  if (row.status !== "pending") {
    throw new AppError(400, `Only a pending payment can be paid (current status: ${row.status})`);
  }
  await query("UPDATE lms_payment SET status = 'completed', paid_at = NOW() WHERE id = ?", [id]);
  if (row.coupon_id) {
    await query("UPDATE lms_coupon SET used_count = used_count + 1 WHERE id = ?", [row.coupon_id]);
  }
  const enrolled = await enrollUser(row.user_id, row.course_id);
  const updated = await queryOne<any>(`${SELECT} WHERE p.id = ?`, [id]);
  return c.json({ ...present(updated), enrolled });
});

router.post("/payments/:id/cancel", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id") ?? "";
  const row = await queryOne<any>(`${SELECT} WHERE p.id = ?`, [id]);
  if (!row) throw new AppError(404, "Payment not found");
  if (user.role !== "admin" && String(row.user_id) !== String(user.id)) {
    throw new AppError(403, "Only the payer or an admin can cancel this payment");
  }
  if (row.status !== "pending") {
    throw new AppError(400, `Only a pending payment can be cancelled (current status: ${row.status})`);
  }
  await query("UPDATE lms_payment SET status = 'failed' WHERE id = ?", [id]);
  const updated = await queryOne<any>(`${SELECT} WHERE p.id = ?`, [id]);
  return c.json(present(updated));
});

router.post("/payments/:id/refund", authRequired, requireRole("admin"), async (c) => {
  const id = c.req.param("id") ?? "";
  const row = await queryOne<any>(`${SELECT} WHERE p.id = ?`, [id]);
  if (!row) throw new AppError(404, "Payment not found");
  if (row.status !== "completed") {
    throw new AppError(400, `Only a completed payment can be refunded (current status: ${row.status})`);
  }
  await query("UPDATE lms_payment SET status = 'refunded' WHERE id = ?", [id]);
  await query(
    "UPDATE lms_enrollment SET status = 'dropped' WHERE user_id = ? AND course_id = ?",
    [row.user_id, row.course_id],
  );
  const updated = await queryOne<any>(`${SELECT} WHERE p.id = ?`, [id]);
  return c.json(present(updated));
});

router.get("/payments/mine", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const rows = await query<any>(
    `${SELECT} WHERE p.user_id = ? ORDER BY p.created_at DESC`,
    [user.id],
  );
  return c.json(rows.map(present));
});

router.get("/payments/:id", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id") ?? "";
  const row = await queryOne<any>(`${SELECT} WHERE p.id = ?`, [id]);
  if (!row) throw new AppError(404, "Payment not found");
  const course = await queryOne<any>("SELECT instructor_id FROM lms_course WHERE id = ?", [row.course_id]);
  const isInstructor = course && String(course.instructor_id) === String(user.id);
  if (user.role !== "admin" && !isInstructor && String(row.user_id) !== String(user.id)) {
    throw new AppError(403, "You cannot view this payment");
  }
  return c.json(present(row));
});

/** Sales list + summary for one course (course instructor or admin). */
router.get("/courses/:courseId/payments", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  const courseId = c.req.param("courseId") ?? "";
  const course = await getCourse(courseId);
  if (user.role !== "admin" && String(course.instructor_id) !== String(user.id)) {
    throw new AppError(403, "Only the course instructor or an admin can view course sales");
  }
  const rows = await query<any>(
    `${SELECT} WHERE p.course_id = ? ORDER BY p.created_at DESC`,
    [courseId],
  );
  const completed = rows.filter((r: any) => r.status === "completed");
  const summary = {
    total_completed: completed.length,
    total_revenue: roundMoney(completed.reduce((sum: number, r: any) => sum + Number(r.final_amount), 0)),
  };
  return c.json({ payments: rows.map(present), summary });
});

export default router;
