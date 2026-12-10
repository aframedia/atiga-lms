import { queryOne } from "../db";

/** Round a money value to 2 decimals (avoids float dust like 134099.999). */
export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

/** A coupon is only usable for a course when it is active, in its validity
 * window, under its usage cap, and either course-wide or bound to that course. */
export function couponUsability(
  coupon: any,
  courseId: string,
): { valid: boolean; reason?: string } {
  if (!coupon) return { valid: false, reason: "Coupon not found" };
  if (!coupon.is_active) return { valid: false, reason: "Coupon is inactive" };
  const now = Date.now();
  if (coupon.valid_from && new Date(coupon.valid_from).getTime() > now) {
    return { valid: false, reason: "Coupon is not yet valid" };
  }
  if (coupon.valid_until && new Date(coupon.valid_until).getTime() < now) {
    return { valid: false, reason: "Coupon has expired" };
  }
  if (coupon.max_uses !== null && coupon.max_uses !== undefined &&
      Number(coupon.used_count) >= Number(coupon.max_uses)) {
    return { valid: false, reason: "Coupon usage limit reached" };
  }
  if (coupon.course_id && String(coupon.course_id) !== String(courseId)) {
    return { valid: false, reason: "Coupon does not apply to this course" };
  }
  return { valid: true };
}

/** Discount for a coupon against a price, capped at the price itself. */
export function computeDiscount(coupon: any, price: number): number {
  if (!coupon) return 0;
  const value = Number(coupon.discount_value);
  if (coupon.discount_type === "percent") {
    return roundMoney(Math.min(price, (price * value) / 100));
  }
  return roundMoney(Math.min(price, value));
}

export async function getCouponByCode(code: string): Promise<any | null> {
  return queryOne<any>("SELECT * FROM lms_coupon WHERE code = ?", [code.trim().toUpperCase()]);
}
