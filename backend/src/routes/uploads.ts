import { Hono } from "hono";
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { authRequired, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

const uploadsDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "uploads");
const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTS = new Set(["pdf", "doc", "docx", "txt", "md", "png", "jpg", "jpeg", "zip"]);

function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  if (i <= 0 || i === name.length - 1) return "";
  return name.slice(i + 1).toLowerCase();
}

/** The caller may download an upload when they uploaded it, are an admin,
 * teach the related course, or are enrolled in the related course. */
async function canDownload(row: any, user: AuthUser): Promise<boolean> {
  if (user.role === "admin") return true;
  if (String(row.user_id) === String(user.id)) return true;
  let courseId: string | null = null;
  if (row.assignment_id) {
    const a = await queryOne<any>("SELECT course_id FROM lms_assignment WHERE id = ?", [row.assignment_id]);
    if (a) courseId = String(a.course_id);
  } else if (row.lesson_id) {
    const l = await queryOne<any>("SELECT course_id FROM course_lesson WHERE id = ?", [row.lesson_id]);
    if (l) courseId = String(l.course_id);
  }
  if (!courseId) return false;
  const course = await queryOne<any>("SELECT instructor_id FROM lms_course WHERE id = ?", [courseId]);
  if (course && String(course.instructor_id) === String(user.id)) return true;
  const enrolled = await queryOne<any>(
    "SELECT id FROM lms_enrollment WHERE user_id = ? AND course_id = ? AND status != 'dropped'",
    [user.id, courseId],
  );
  return !!enrolled;
}

router.post("/api/uploads", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const body = await c.req.parseBody().catch(() => ({} as Record<string, string | File>));
  const file = body["file"];
  if (!file || typeof file === "string" || typeof (file as File).arrayBuffer !== "function") {
    throw new AppError(400, "No file provided: send a multipart form with a 'file' field");
  }
  const f = file as File;
  const ext = extOf(f.name || "");
  if (!ext || !ALLOWED_EXTS.has(ext)) {
    throw new AppError(400, `File type not allowed. Allowed: ${[...ALLOWED_EXTS].sort().join(", ")}`);
  }
  if (f.size > MAX_BYTES) throw new AppError(400, "File is too large: maximum size is 10 MB");
  if (f.size === 0) throw new AppError(400, "File is empty");

  const assignmentId = typeof body["assignment_id"] === "string" && body["assignment_id"] ? String(body["assignment_id"]) : null;
  const lessonId = typeof body["lesson_id"] === "string" && body["lesson_id"] ? String(body["lesson_id"]) : null;
  if (assignmentId) {
    const a = await queryOne<any>("SELECT id FROM lms_assignment WHERE id = ?", [assignmentId]);
    if (!a) throw new AppError(404, "Assignment not found");
  }
  if (lessonId) {
    const l = await queryOne<any>("SELECT id FROM course_lesson WHERE id = ?", [lessonId]);
    if (!l) throw new AppError(404, "Lesson not found");
  }

  const storedName = `${crypto.randomUUID()}.${ext}`;
  await mkdir(uploadsDir, { recursive: true });
  await writeFile(join(uploadsDir, storedName), Buffer.from(await f.arrayBuffer()));

  const id = crypto.randomUUID();
  try {
    await query(
      "INSERT INTO lms_upload (id, user_id, original_name, stored_name, mime_type, size_bytes, assignment_id, lesson_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [id, user.id, f.name, storedName, f.type || null, f.size, assignmentId, lessonId],
    );
  } catch (err) {
    await unlink(join(uploadsDir, storedName)).catch(() => {});
    throw err;
  }
  return c.json(
    {
      id,
      url: `/uploads/${storedName}`,
      original_name: f.name,
      size_bytes: f.size,
      mime_type: f.type || null,
      assignment_id: assignmentId,
      lesson_id: lessonId,
    },
    201,
  );
});

router.get("/api/uploads/mine", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  return c.json(
    await query<any>("SELECT * FROM lms_upload WHERE user_id = ? ORDER BY created_at DESC, id DESC", [user.id]),
  );
});

router.get("/uploads/:name", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const name = c.req.param("name");
  // Never serve outside backend/uploads/: reject separators and traversal.
  if (!name || name.includes("/") || name.includes("\\") || name.includes("..")) {
    throw new AppError(404, "File not found");
  }
  const row = await queryOne<any>("SELECT * FROM lms_upload WHERE stored_name = ?", [name]);
  if (!row) throw new AppError(404, "File not found");
  if (!(await canDownload(row, user))) throw new AppError(403, "You do not have access to this file");
  let buf: Buffer;
  try {
    buf = await readFile(join(uploadsDir, name));
  } catch {
    throw new AppError(404, "File not found");
  }
  const safeName = String(row.original_name).replace(/["\r\n]/g, "");
  const headers: Record<string, string> = {
    "Content-Type": row.mime_type || "application/octet-stream",
    "Content-Disposition": `attachment; filename="${safeName}"`,
    "Content-Length": String(buf.length),
  };
  return new Response(buf as unknown as ArrayBuffer, { status: 200, headers });
});

export default router;
