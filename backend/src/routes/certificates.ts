import { Hono } from "hono";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { authRequired, type AuthUser } from "../middleware/auth";
import { buildCertificatePdf } from "../utils/certificate-pdf";

const router = new Hono<{ Variables: { user: AuthUser } }>();

function newCertificateId(): string {
  return "CERT-" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
}

function pdfUrl(certificateId: string): string {
  return `/api/certificates/${certificateId}/pdf`;
}

function verifyUrl(certificateId: string): string {
  return `/verify/${certificateId}`;
}

function withUrls<T extends { certificate_id?: string }>(cert: T): T & { pdf_url: string; verify_url: string } {
  const id = String(cert.certificate_id ?? "");
  return { ...cert, pdf_url: pdfUrl(id), verify_url: verifyUrl(id) };
}

function publicVerifyUrl(certificateId: string): string {
  const base = (process.env.FRONTEND_URL || process.env.VITE_ORIGIN || process.env.CORS_ORIGIN || "http://localhost:5173").replace(/\/$/, "");
  return `${base}/verify/${certificateId}`;
}

// In-memory cache of generated PDFs, keyed by certificate_id + issued_at.
const pdfCache = new Map<string, { key: string; bytes: Uint8Array }>();

router.get("/me/certificates", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const rows = await query<any>(
    "SELECT cert.*, co.title as course_title, co.slug as course_slug FROM lms_certificate cert JOIN lms_course co ON co.id = cert.course_id WHERE cert.user_id = ? ORDER BY cert.issued_at DESC",
    [user.id],
  );
  return c.json(rows.map((r: any) => withUrls(r)));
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
  // Re-claiming returns the existing certificate (same ID), not a new one.
  const existing = await queryOne<any>("SELECT * FROM lms_certificate WHERE user_id = ? AND course_id = ?", [user.id, courseId]);
  if (existing) return c.json({ ...withUrls(existing), percent }, 200);
  const certId = newCertificateId();
  await query(
    "INSERT INTO lms_certificate (user_id, course_id, certificate_id) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE certificate_id = VALUES(certificate_id)",
    [user.id, courseId, certId],
  );
  const cert = await queryOne<any>("SELECT * FROM lms_certificate WHERE user_id = ? AND course_id = ?", [user.id, courseId]);
  return c.json({ ...withUrls(cert), percent }, 201);
});

// NOTE: the /pdf route must be registered BEFORE /:certificateId,
// otherwise "pdf" would be treated as a certificate ID.
router.get("/certificates/:certificateId/pdf", async (c) => {
  const certificateId = c.req.param("certificateId");
  const cert = await queryOne<any>(
    "SELECT cert.*, u.name as user_name, co.title as course_title, co.instructor_id, iu.name as instructor_name FROM lms_certificate cert JOIN users u ON u.id = cert.user_id JOIN lms_course co ON co.id = cert.course_id LEFT JOIN users iu ON iu.id = co.instructor_id WHERE cert.certificate_id = ?",
    [certificateId],
  );
  if (!cert) throw new AppError(404, "Certificate not found");
  const cacheKey = `${cert.certificate_id}|${String(cert.issued_at)}`;
  let bytes = pdfCache.get(cert.certificate_id)?.key === cacheKey
    ? pdfCache.get(cert.certificate_id)!.bytes
    : undefined;
  if (!bytes) {
    bytes = await buildCertificatePdf({
      studentName: cert.user_name || "Student",
      courseTitle: cert.course_title || "Course",
      instructorName: cert.instructor_name || "Instructor",
      issuedAt: cert.issued_at,
      certificateId: cert.certificate_id,
      verifyUrl: publicVerifyUrl(cert.certificate_id),
    });
    pdfCache.set(cert.certificate_id, { key: cacheKey, bytes });
  }
  return new Response(bytes as any, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="certificate-${cert.certificate_id}.pdf"`,
      "Content-Length": String(bytes.length),
    },
  });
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
