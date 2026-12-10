import { Hono } from "hono";
import { z } from "zod";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { authRequired, requireRole, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function getUser(id: string) {
  return queryOne<any>("SELECT id, name, email, role FROM users WHERE id = ?", [id]);
}

async function requireTeacher(id: string) {
  const u = await getUser(id);
  if (!u) throw new AppError(404, "User not found");
  if (u.role !== "instructor" && u.role !== "admin") {
    throw new AppError(400, "Teacher must be an instructor or admin");
  }
  return u;
}

async function getYear(id: string) {
  const year = await queryOne<any>("SELECT * FROM school_academic_year WHERE id = ?", [id]);
  if (!year) throw new AppError(404, "Academic year not found");
  return year;
}

async function getClass(id: string) {
  const cls = await queryOne<any>("SELECT * FROM school_class WHERE id = ?", [id]);
  if (!cls) throw new AppError(404, "Class not found");
  return cls;
}

async function getSubject(id: string) {
  const subj = await queryOne<any>("SELECT * FROM school_subject WHERE id = ?", [id]);
  if (!subj) throw new AppError(404, "Subject not found");
  return subj;
}

function isDup(err: any): boolean {
  return err?.code === "ER_DUP_ENTRY";
}

/** Can this user see this class? Admin: yes. Homeroom/subject teacher: yes.
 *  Student: only their own class. Parent: only a class of their child. */
async function canSeeClass(classId: string, user: AuthUser): Promise<boolean> {
  if (user.role === "admin") return true;
  if (user.role === "instructor") {
    const row = await queryOne<any>(
      `SELECT 1 AS ok FROM school_class sc
        LEFT JOIN school_class_subject scs ON scs.class_id = sc.id AND scs.teacher_id = ?
        WHERE sc.id = ? AND (sc.homeroom_teacher_id = ? OR scs.teacher_id IS NOT NULL)`,
      [user.id, classId, user.id],
    );
    return !!row;
  }
  if (user.role === "student") {
    const row = await queryOne<any>(
      "SELECT 1 AS ok FROM school_class_student WHERE class_id = ? AND student_id = ?",
      [classId, user.id],
    );
    return !!row;
  }
  if (user.role === "parent") {
    const row = await queryOne<any>(
      `SELECT 1 AS ok FROM school_class_student cs
        JOIN school_parent_student ps ON ps.student_id = cs.student_id
        WHERE cs.class_id = ? AND ps.parent_id = ?`,
      [classId, user.id],
    );
    return !!row;
  }
  return false;
}

/** WHERE fragment limiting class rows to what `user` may see. */
function classVisibility(user: AuthUser): { sql: string; params: any[] } {
  if (user.role === "admin") return { sql: "1 = 1", params: [] };
  if (user.role === "instructor") {
    return {
      sql: `(sc.homeroom_teacher_id = ? OR EXISTS (SELECT 1 FROM school_class_subject scs WHERE scs.class_id = sc.id AND scs.teacher_id = ?))`,
      params: [user.id, user.id],
    };
  }
  if (user.role === "student") {
    return {
      sql: `EXISTS (SELECT 1 FROM school_class_student cs WHERE cs.class_id = sc.id AND cs.student_id = ?)`,
      params: [user.id],
    };
  }
  // parent
  return {
    sql: `EXISTS (SELECT 1 FROM school_class_student cs JOIN school_parent_student ps ON ps.student_id = cs.student_id WHERE cs.class_id = sc.id AND ps.parent_id = ?)`,
    params: [user.id],
  };
}

async function classWithCounts(id: string) {
  return queryOne<any>(
    `SELECT sc.*, y.name AS academic_year_name,
        (SELECT COUNT(*) FROM school_class_student cs WHERE cs.class_id = sc.id) AS student_count,
        (SELECT COUNT(*) FROM school_class_subject scs WHERE scs.class_id = sc.id) AS subject_count,
        ht.name AS homeroom_teacher_name
      FROM school_class sc
      JOIN school_academic_year y ON y.id = sc.academic_year_id
      LEFT JOIN users ht ON ht.id = sc.homeroom_teacher_id
      WHERE sc.id = ?`,
    [id],
  );
}

// ---------------------------------------------------------------------------
// Academic years
// ---------------------------------------------------------------------------

const yearSchema = z.object({
  name: z.string().min(1).max(20),
  start_date: z.string().optional().nullable(),
  end_date: z.string().optional().nullable(),
  is_active: z.boolean().optional().nullable(),
});

router.get("/school/years", authRequired, async (c) => {
  return c.json(await query<any>(
    "SELECT * FROM school_academic_year ORDER BY is_active DESC, name DESC",
  ));
});

router.get("/school/years/active", authRequired, async (c) => {
  const year = await queryOne<any>(
    "SELECT * FROM school_academic_year WHERE is_active = 1 ORDER BY name DESC LIMIT 1",
  );
  if (!year) return c.json(null);
  const semester = await queryOne<any>(
    "SELECT * FROM school_semester WHERE academic_year_id = ? AND is_active = 1 ORDER BY name DESC LIMIT 1",
    [year.id],
  );
  return c.json({ ...year, active_semester: semester ?? null });
});

router.post("/school/years", authRequired, requireRole("admin"), async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = yearSchema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;
  const id = crypto.randomUUID();
  try {
    await query(
      "INSERT INTO school_academic_year (id, name, start_date, end_date, is_active) VALUES (?, ?, ?, ?, ?)",
      [id, d.name, d.start_date ?? null, d.end_date ?? null, d.is_active ? 1 : 0],
    );
  } catch (err: any) {
    if (isDup(err)) throw new AppError(409, "Academic year with this name already exists");
    throw err;
  }
  if (d.is_active) {
    await query("UPDATE school_academic_year SET is_active = 0 WHERE id != ?", [id]);
  }
  return c.json(await queryOne<any>("SELECT * FROM school_academic_year WHERE id = ?", [id]), 201);
});

router.patch("/school/years/:id", authRequired, requireRole("admin"), async (c) => {
  const id = c.req.param("id") ?? "";
  await getYear(id);
  const body = await c.req.json().catch(() => ({}));
  const parsed = yearSchema.partial().safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;
  const fields: string[] = [];
  const params: any[] = [];
  if (d.name !== undefined) { fields.push("name = ?"); params.push(d.name); }
  if (d.start_date !== undefined) { fields.push("start_date = ?"); params.push(d.start_date); }
  if (d.end_date !== undefined) { fields.push("end_date = ?"); params.push(d.end_date); }
  if (d.is_active !== undefined) { fields.push("is_active = ?"); params.push(d.is_active ? 1 : 0); }
  if (!fields.length) throw new AppError(400, "Nothing to update");
  try {
    await query(`UPDATE school_academic_year SET ${fields.join(", ")} WHERE id = ?`, [...params, id]);
  } catch (err: any) {
    if (isDup(err)) throw new AppError(409, "Academic year with this name already exists");
    throw err;
  }
  if (d.is_active) {
    await query("UPDATE school_academic_year SET is_active = 0 WHERE id != ?", [id]);
  }
  return c.json(await queryOne<any>("SELECT * FROM school_academic_year WHERE id = ?", [id]));
});

// ---------------------------------------------------------------------------
// Semesters
// ---------------------------------------------------------------------------

const semesterSchema = z.object({
  name: z.enum(["Ganjil", "Genap"]),
  start_date: z.string().optional().nullable(),
  end_date: z.string().optional().nullable(),
  is_active: z.boolean().optional().nullable(),
});

router.get("/school/years/:yearId/semesters", authRequired, async (c) => {
  const yearId = c.req.param("yearId") ?? "";
  await getYear(yearId);
  return c.json(await query<any>(
    "SELECT * FROM school_semester WHERE academic_year_id = ? ORDER BY is_active DESC, name ASC",
    [yearId],
  ));
});

router.post("/school/years/:yearId/semesters", authRequired, requireRole("admin"), async (c) => {
  const yearId = c.req.param("yearId") ?? "";
  await getYear(yearId);
  const body = await c.req.json().catch(() => ({}));
  const parsed = semesterSchema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;
  const id = crypto.randomUUID();
  try {
    await query(
      "INSERT INTO school_semester (id, academic_year_id, name, start_date, end_date, is_active) VALUES (?, ?, ?, ?, ?, ?)",
      [id, yearId, d.name, d.start_date ?? null, d.end_date ?? null, d.is_active ? 1 : 0],
    );
  } catch (err: any) {
    if (isDup(err)) throw new AppError(409, "Semester already exists for this academic year");
    throw err;
  }
  if (d.is_active) {
    await query(
      "UPDATE school_semester SET is_active = 0 WHERE academic_year_id = ? AND id != ?",
      [yearId, id],
    );
  }
  return c.json(await queryOne<any>("SELECT * FROM school_semester WHERE id = ?", [id]), 201);
});

router.patch("/school/semesters/:id", authRequired, requireRole("admin"), async (c) => {
  const id = c.req.param("id") ?? "";
  const sem = await queryOne<any>("SELECT * FROM school_semester WHERE id = ?", [id]);
  if (!sem) throw new AppError(404, "Semester not found");
  const body = await c.req.json().catch(() => ({}));
  const parsed = semesterSchema.partial().safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;
  const fields: string[] = [];
  const params: any[] = [];
  if (d.name !== undefined) { fields.push("name = ?"); params.push(d.name); }
  if (d.start_date !== undefined) { fields.push("start_date = ?"); params.push(d.start_date); }
  if (d.end_date !== undefined) { fields.push("end_date = ?"); params.push(d.end_date); }
  if (d.is_active !== undefined) { fields.push("is_active = ?"); params.push(d.is_active ? 1 : 0); }
  if (!fields.length) throw new AppError(400, "Nothing to update");
  try {
    await query(`UPDATE school_semester SET ${fields.join(", ")} WHERE id = ?`, [...params, id]);
  } catch (err: any) {
    if (isDup(err)) throw new AppError(409, "Semester already exists for this academic year");
    throw err;
  }
  if (d.is_active) {
    await query(
      "UPDATE school_semester SET is_active = 0 WHERE academic_year_id = ? AND id != ?",
      [sem.academic_year_id, id],
    );
  }
  return c.json(await queryOne<any>("SELECT * FROM school_semester WHERE id = ?", [id]));
});

// ---------------------------------------------------------------------------
// Classes (rombel)
// ---------------------------------------------------------------------------

const classSchema = z.object({
  academic_year_id: z.string().min(1),
  grade: z.number().int().min(7).max(9),
  name: z.string().min(1).max(20),
  homeroom_teacher_id: z.string().optional().nullable(),
  capacity: z.number().int().min(1).optional().nullable(),
});

router.get("/school/classes", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const q = c.req.query();
  const vis = classVisibility(user);
  const where: string[] = [vis.sql];
  const params: any[] = [...vis.params];
  if (q.academic_year_id) { where.push("sc.academic_year_id = ?"); params.push(q.academic_year_id); }
  if (q.grade) { where.push("sc.grade = ?"); params.push(Number(q.grade)); }
  return c.json(await query<any>(
    `SELECT sc.*, y.name AS academic_year_name,
        (SELECT COUNT(*) FROM school_class_student cs WHERE cs.class_id = sc.id) AS student_count,
        ht.name AS homeroom_teacher_name
      FROM school_class sc
      JOIN school_academic_year y ON y.id = sc.academic_year_id
      LEFT JOIN users ht ON ht.id = sc.homeroom_teacher_id
      WHERE ${where.join(" AND ")}
      ORDER BY sc.grade ASC, sc.name ASC`,
    params,
  ));
});

router.get("/school/my-classes", authRequired, requireRole("instructor", "admin"), async (c) => {
  const user = c.get("user") as AuthUser;
  if (user.role === "admin") {
    return c.json(await query<any>(
      `SELECT sc.*, y.name AS academic_year_name,
          (SELECT COUNT(*) FROM school_class_student cs WHERE cs.class_id = sc.id) AS student_count,
          ht.name AS homeroom_teacher_name
        FROM school_class sc
        JOIN school_academic_year y ON y.id = sc.academic_year_id
        LEFT JOIN users ht ON ht.id = sc.homeroom_teacher_id
        ORDER BY sc.grade ASC, sc.name ASC`,
    ));
  }
  return c.json(await query<any>(
    `SELECT sc.*, y.name AS academic_year_name,
        (SELECT COUNT(*) FROM school_class_student cs WHERE cs.class_id = sc.id) AS student_count,
        ht.name AS homeroom_teacher_name,
        (sc.homeroom_teacher_id = ?) AS is_homeroom
      FROM school_class sc
      JOIN school_academic_year y ON y.id = sc.academic_year_id
      LEFT JOIN users ht ON ht.id = sc.homeroom_teacher_id
      WHERE sc.homeroom_teacher_id = ?
         OR EXISTS (SELECT 1 FROM school_class_subject scs WHERE scs.class_id = sc.id AND scs.teacher_id = ?)
      ORDER BY sc.grade ASC, sc.name ASC`,
    [user.id, user.id, user.id],
  ));
});

router.get("/school/classes/:id", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id") ?? "";
  const cls = await classWithCounts(id);
  if (!cls) throw new AppError(404, "Class not found");
  if (!(await canSeeClass(id, user))) throw new AppError(403, "You cannot view this class");
  const students = await query<any>(
    `SELECT cs.student_id, u.name AS student_name, u.email AS student_email, cs.created_at
      FROM school_class_student cs JOIN users u ON u.id = cs.student_id
      WHERE cs.class_id = ? ORDER BY u.name ASC`,
    [id],
  );
  const subjects = await query<any>(
    `SELECT scs.subject_id, s.code AS subject_code, s.name AS subject_name, s.grade AS subject_grade,
        scs.teacher_id, t.name AS teacher_name
      FROM school_class_subject scs
      JOIN school_subject s ON s.id = scs.subject_id
      LEFT JOIN users t ON t.id = scs.teacher_id
      WHERE scs.class_id = ? ORDER BY s.name ASC`,
    [id],
  );
  return c.json({ ...cls, students, subjects });
});

router.post("/school/classes", authRequired, requireRole("admin"), async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = classSchema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;
  await getYear(d.academic_year_id);
  if (d.homeroom_teacher_id) await requireTeacher(d.homeroom_teacher_id);
  const id = crypto.randomUUID();
  try {
    await query(
      "INSERT INTO school_class (id, academic_year_id, grade, name, homeroom_teacher_id, capacity) VALUES (?, ?, ?, ?, ?, ?)",
      [id, d.academic_year_id, d.grade, d.name, d.homeroom_teacher_id ?? null, d.capacity ?? 32],
    );
  } catch (err: any) {
    if (isDup(err)) throw new AppError(409, "A class with this name already exists in this academic year");
    throw err;
  }
  return c.json(await classWithCounts(id), 201);
});

router.patch("/school/classes/:id", authRequired, requireRole("admin"), async (c) => {
  const id = c.req.param("id") ?? "";
  await getClass(id);
  const body = await c.req.json().catch(() => ({}));
  const parsed = classSchema.partial().omit({ academic_year_id: true }).safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;
  if (d.homeroom_teacher_id) await requireTeacher(d.homeroom_teacher_id);
  const fields: string[] = [];
  const params: any[] = [];
  if (d.grade !== undefined) { fields.push("grade = ?"); params.push(d.grade); }
  if (d.name !== undefined) { fields.push("name = ?"); params.push(d.name); }
  if (d.homeroom_teacher_id !== undefined) { fields.push("homeroom_teacher_id = ?"); params.push(d.homeroom_teacher_id); }
  if (d.capacity !== undefined) { fields.push("capacity = ?"); params.push(d.capacity); }
  if (!fields.length) throw new AppError(400, "Nothing to update");
  try {
    await query(`UPDATE school_class SET ${fields.join(", ")} WHERE id = ?`, [...params, id]);
  } catch (err: any) {
    if (isDup(err)) throw new AppError(409, "A class with this name already exists in this academic year");
    throw err;
  }
  return c.json(await classWithCounts(id));
});

router.delete("/school/classes/:id", authRequired, requireRole("admin"), async (c) => {
  const id = c.req.param("id") ?? "";
  const cls = await getClass(id);
  const countRow = await queryOne<any>(
    "SELECT COUNT(*) AS n FROM school_class_student WHERE class_id = ?",
    [id],
  );
  if (Number(countRow?.n || 0) > 0) {
    throw new AppError(400, "Cannot delete a class that still has students");
  }
  await query("DELETE FROM school_class WHERE id = ?", [id]);
  return c.json({ deleted: true, id: cls.id });
});

// ---------------------------------------------------------------------------
// Class students
// ---------------------------------------------------------------------------

router.post("/school/classes/:id/students", authRequired, requireRole("admin"), async (c) => {
  const id = c.req.param("id") ?? "";
  const cls = await getClass(id);
  const body = await c.req.json().catch(() => ({}));
  const parsed = z.object({ student_id: z.string().min(1) }).safeParse(body);
  if (!parsed.success) throw new AppError(400, "student_id is required");
  const student = await getUser(parsed.data.student_id);
  if (!student) throw new AppError(404, "Student not found");
  if (student.role !== "student") throw new AppError(400, "Only student-role users can join a class");
  const existing = await queryOne<any>(
    "SELECT 1 AS ok FROM school_class_student WHERE class_id = ? AND student_id = ?",
    [id, student.id],
  );
  if (existing) throw new AppError(409, "Student is already in this class");
  const other = await queryOne<any>(
    `SELECT sc.name AS class_name FROM school_class_student cs
      JOIN school_class sc ON sc.id = cs.class_id
      WHERE cs.student_id = ? AND sc.academic_year_id = ?`,
    [student.id, cls.academic_year_id],
  );
  if (other) {
    throw new AppError(409, `Student is already in class ${other.class_name} in this academic year`);
  }
  await query(
    "INSERT INTO school_class_student (id, class_id, student_id) VALUES (?, ?, ?)",
    [crypto.randomUUID(), id, student.id],
  );
  return c.json({ class_id: id, student_id: student.id, student_name: student.name }, 201);
});

router.delete("/school/classes/:id/students/:studentId", authRequired, requireRole("admin"), async (c) => {
  const id = c.req.param("id") ?? "";
  const studentId = c.req.param("studentId") ?? "";
  await getClass(id);
  await query("DELETE FROM school_class_student WHERE class_id = ? AND student_id = ?", [id, studentId]);
  return c.json({ deleted: true, class_id: id, student_id: studentId });
});

// ---------------------------------------------------------------------------
// Subjects
// ---------------------------------------------------------------------------

const subjectSchema = z.object({
  code: z.string().min(1).max(20),
  name: z.string().min(1).max(100),
  grade: z.number().int().min(7).max(9).optional().nullable(),
  description: z.string().optional().nullable(),
  course_id: z.string().optional().nullable(),
});

router.get("/school/subjects", authRequired, async (c) => {
  const q = c.req.query();
  const where: string[] = [];
  const params: any[] = [];
  if (q.grade) { where.push("s.grade = ? OR s.grade IS NULL"); params.push(Number(q.grade)); }
  if (q.course_id) { where.push("s.course_id = ?"); params.push(q.course_id); }
  return c.json(await query<any>(
    `SELECT s.*, c.title AS course_title
      FROM school_subject s LEFT JOIN lms_course c ON c.id = s.course_id
      ${where.length ? "WHERE " + where.join(" AND ") : ""}
      ORDER BY s.name ASC`,
    params,
  ));
});

router.post("/school/subjects", authRequired, requireRole("admin"), async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = subjectSchema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;
  if (d.course_id) {
    const course = await queryOne<any>("SELECT id FROM lms_course WHERE id = ?", [d.course_id]);
    if (!course) throw new AppError(404, "Course not found");
  }
  const id = crypto.randomUUID();
  try {
    await query(
      "INSERT INTO school_subject (id, code, name, grade, description, course_id) VALUES (?, ?, ?, ?, ?, ?)",
      [id, d.code.toUpperCase(), d.name, d.grade ?? null, d.description ?? null, d.course_id ?? null],
    );
  } catch (err: any) {
    if (isDup(err)) throw new AppError(409, "A subject with this code already exists");
    throw err;
  }
  return c.json(await queryOne<any>("SELECT * FROM school_subject WHERE id = ?", [id]), 201);
});

router.patch("/school/subjects/:id", authRequired, requireRole("admin"), async (c) => {
  const id = c.req.param("id") ?? "";
  await getSubject(id);
  const body = await c.req.json().catch(() => ({}));
  const parsed = subjectSchema.partial().safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;
  if (d.course_id) {
    const course = await queryOne<any>("SELECT id FROM lms_course WHERE id = ?", [d.course_id]);
    if (!course) throw new AppError(404, "Course not found");
  }
  const fields: string[] = [];
  const params: any[] = [];
  if (d.code !== undefined) { fields.push("code = ?"); params.push(d.code.toUpperCase()); }
  if (d.name !== undefined) { fields.push("name = ?"); params.push(d.name); }
  if (d.grade !== undefined) { fields.push("grade = ?"); params.push(d.grade); }
  if (d.description !== undefined) { fields.push("description = ?"); params.push(d.description); }
  if (d.course_id !== undefined) { fields.push("course_id = ?"); params.push(d.course_id); }
  if (!fields.length) throw new AppError(400, "Nothing to update");
  try {
    await query(`UPDATE school_subject SET ${fields.join(", ")} WHERE id = ?`, [...params, id]);
  } catch (err: any) {
    if (isDup(err)) throw new AppError(409, "A subject with this code already exists");
    throw err;
  }
  return c.json(await queryOne<any>("SELECT * FROM school_subject WHERE id = ?", [id]));
});

router.delete("/school/subjects/:id", authRequired, requireRole("admin"), async (c) => {
  const id = c.req.param("id") ?? "";
  await getSubject(id);
  const countRow = await queryOne<any>(
    "SELECT COUNT(*) AS n FROM school_class_subject WHERE subject_id = ?",
    [id],
  );
  if (Number(countRow?.n || 0) > 0) {
    throw new AppError(400, "Cannot delete a subject that is assigned to a class");
  }
  await query("DELETE FROM school_subject WHERE id = ?", [id]);
  return c.json({ deleted: true, id });
});

// ---------------------------------------------------------------------------
// Class subjects (assign a subject + teacher to a class)
// ---------------------------------------------------------------------------

router.post("/school/classes/:id/subjects", authRequired, requireRole("admin"), async (c) => {
  const id = c.req.param("id") ?? "";
  await getClass(id);
  const body = await c.req.json().catch(() => ({}));
  const parsed = z.object({
    subject_id: z.string().min(1),
    teacher_id: z.string().optional().nullable(),
  }).safeParse(body);
  if (!parsed.success) throw new AppError(400, "subject_id is required");
  await getSubject(parsed.data.subject_id);
  if (parsed.data.teacher_id) await requireTeacher(parsed.data.teacher_id);
  await query(
    `INSERT INTO school_class_subject (id, class_id, subject_id, teacher_id) VALUES (?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE teacher_id = VALUES(teacher_id)`,
    [crypto.randomUUID(), id, parsed.data.subject_id, parsed.data.teacher_id ?? null],
  );
  return c.json(await queryOne<any>(
    `SELECT scs.*, s.code AS subject_code, s.name AS subject_name, t.name AS teacher_name
      FROM school_class_subject scs
      JOIN school_subject s ON s.id = scs.subject_id
      LEFT JOIN users t ON t.id = scs.teacher_id
      WHERE scs.class_id = ? AND scs.subject_id = ?`,
    [id, parsed.data.subject_id],
  ), 201);
});

router.delete("/school/classes/:id/subjects/:subjectId", authRequired, requireRole("admin"), async (c) => {
  const id = c.req.param("id") ?? "";
  const subjectId = c.req.param("subjectId") ?? "";
  await getClass(id);
  await query("DELETE FROM school_class_subject WHERE class_id = ? AND subject_id = ?", [id, subjectId]);
  return c.json({ deleted: true, class_id: id, subject_id: subjectId });
});

// ---------------------------------------------------------------------------
// Parents
// ---------------------------------------------------------------------------

router.post("/school/parents/link", authRequired, requireRole("admin"), async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = z.object({
    parent_id: z.string().min(1),
    student_id: z.string().min(1),
    relationship: z.string().max(50).optional().nullable(),
  }).safeParse(body);
  if (!parsed.success) throw new AppError(400, "parent_id and student_id are required");
  const parent = await getUser(parsed.data.parent_id);
  if (!parent) throw new AppError(404, "Parent not found");
  if (parent.role !== "parent") throw new AppError(400, "parent_id must be a parent-role user");
  const student = await getUser(parsed.data.student_id);
  if (!student) throw new AppError(404, "Student not found");
  if (student.role !== "student") throw new AppError(400, "student_id must be a student-role user");
  const existing = await queryOne<any>(
    "SELECT 1 AS ok FROM school_parent_student WHERE parent_id = ? AND student_id = ?",
    [parent.id, student.id],
  );
  if (existing) throw new AppError(409, "Parent is already linked to this student");
  const id = crypto.randomUUID();
  await query(
    "INSERT INTO school_parent_student (id, parent_id, student_id, relationship) VALUES (?, ?, ?, ?)",
    [id, parent.id, student.id, parsed.data.relationship ?? "Orang Tua"],
  );
  return c.json({ id, parent_id: parent.id, parent_name: parent.name, student_id: student.id, student_name: student.name }, 201);
});

router.delete("/school/parents/link/:parentId/:studentId", authRequired, requireRole("admin"), async (c) => {
  const parentId = c.req.param("parentId") ?? "";
  const studentId = c.req.param("studentId") ?? "";
  await query("DELETE FROM school_parent_student WHERE parent_id = ? AND student_id = ?", [parentId, studentId]);
  return c.json({ deleted: true, parent_id: parentId, student_id: studentId });
});

// Admin user lookup for the school pickers (homeroom teachers, students,
// parents). No general user-listing endpoint existed before this.
router.get("/school/users", authRequired, requireRole("admin"), async (c) => {
  const q = c.req.query();
  const where: string[] = [];
  const params: any[] = [];
  if (q.role) { where.push("role = ?"); params.push(q.role); }
  if (q.search) {
    where.push("(name LIKE ? OR email LIKE ?)");
    params.push(`%${q.search}%`, `%${q.search}%`);
  }
  return c.json(await query<any>(
    `SELECT id, name, email, role FROM users
      ${where.length ? "WHERE " + where.join(" AND ") : ""}
      ORDER BY name ASC`,
    params,
  ));
});

router.get("/school/my-children", authRequired, requireRole("parent"), async (c) => {
  const user = c.get("user") as AuthUser;
  return c.json(await query<any>(
    `SELECT ps.student_id, u.name AS student_name, u.email AS student_email, ps.relationship,
        sc.id AS class_id, sc.name AS class_name, sc.grade, y.name AS academic_year_name
      FROM school_parent_student ps
      JOIN users u ON u.id = ps.student_id
      LEFT JOIN school_class_student cs ON cs.student_id = ps.student_id
      LEFT JOIN school_class sc ON sc.id = cs.class_id
      LEFT JOIN school_academic_year y ON y.id = sc.academic_year_id
      WHERE ps.parent_id = ?
      ORDER BY u.name ASC`,
    [user.id],
  ));
});

export default router;
