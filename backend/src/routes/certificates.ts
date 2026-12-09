import { Hono } from "hono";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { authRequired, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

function newCertificateId(): string {
  return "CERT-" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
}

router.get("/me/certificates", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  return c.json(await query<any>(
    "SELECT cert.*, co.title as course_title, co.slug as course_slug FROM lms_certificate cert JOIN lms_course co ON co.id = cert.course_id WHERE cert.user_id = ? ORDER BY cert.issued_at DESC",
    [user.id],
  ));
});

router.post("/courses/:courseId/certificate", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const courseId = c.req.param("courseId");
  const course = await queryOne("SELECT id FROM lms_course WHERE id = ?", [courseId]);
  if (!course) throw new AppError(404, "Course not found");
  const totalRow = await queryOne<any>("SELECT COUNT(*) as total FROM course_lesson WHERE course_id = ?", [courseId]);
  const doneRow = await queryOne<any>("SELECT COUNT(*) as done FROM lms_course_progress WHERE user_id = ? AND course_id = ? AND completed = 1", [user.id, courseId]);
  const total = Number(totalRow?.total || 0);
  const done = Number(doneRow?.done || 0);
  const percent = total ? Math.round((done / total) * 100) : 0;
  if (total === 0 || percent < 100) throw new AppError(400, `Course not complete: ${percent}% complete (${done}/${total} lessons). 100% required for a certificate.`);
  const certId = newCertificateId();
  await query(
    "INSERT INTO lms_certificate (user_id, course_id, certificate_id) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE certificate_id = VALUES(certificate_id)",
    [user.id, courseId, certId],
  );
  const cert = await queryOne<any>("SELECT * FROM lms_certificate WHERE user_id = ? AND course_id = ?", [user.id, courseId]);
  return c.json({ ...cert, percent }, 201);
});

router.get("/certificates/:certificateId", async (c) => {
  const certificateId = c.req.param("certificateId");
  const cert = await queryOne<any>(
    "SELECT cert.*, u.name as user_name, co.title as course_title FROM lms_certificate cert JOIN users u ON u.id = cert.user_id JOIN lms_course co ON co.id = cert.course_id WHERE cert.certificate_id = ?",
    [certificateId],
  );
  if (!cert) throw new AppError(404, "Certificate not found");
  return c.json({ valid: true, ...cert });
});

export default router;
