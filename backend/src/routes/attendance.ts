import { Hono } from "hono";
import { z } from "zod";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { authRequired, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export const ATTENDANCE_STATUSES = ["H", "S", "I", "A"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const STATUS_LABELS: Record<AttendanceStatus, string> = {
  H: "Hadir",
  S: "Sakit",
  I: "Izin",
  A: "Alpa",
};

/** Today's date as YYYY-MM-DD in Asia/Jakarta. */
function todayID(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

/** True when `value` is a real calendar date in YYYY-MM-DD form. */
function isRealDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return (
    d.getFullYear() === Number(m[1]) &&
    d.getMonth() === Number(m[2]) - 1 &&
    d.getDate() === Number(m[3])
  );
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

async function getSemester(id: string) {
  const sem = await queryOne<any>(
    "SELECT id, academic_year_id, name, DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date, DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date, is_active FROM school_semester WHERE id = ?",
    [id],
  );
  if (!sem) throw new AppError(404, "Semester not found");
  return sem;
}

/** Resolve ?semester_id= or fall back to the active semester. */
async function resolveSemester(c: any) {
  const q = c.req.query();
  if (q.semester_id) return getSemester(String(q.semester_id));
  const sem = await queryOne<any>(
    "SELECT id, academic_year_id, name, DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date, DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date, is_active FROM school_semester WHERE is_active = 1 ORDER BY start_date DESC, name DESC LIMIT 1",
  );
  if (!sem) throw new AppError(400, "No active semester — an admin must activate one first");
  return sem;
}

/** Is `userId` the homeroom teacher of `classId`? */
async function isHomeroom(classId: string, userId: string): Promise<boolean> {
  const row = await queryOne<any>(
    "SELECT 1 AS ok FROM school_class WHERE id = ? AND homeroom_teacher_id = ?",
    [classId, userId],
  );
  return !!row;
}

/** Is `userId` a subject teacher of `classId` (or its homeroom teacher)? */
async function isClassTeacher(classId: string, userId: string): Promise<boolean> {
  if (await isHomeroom(classId, userId)) return true;
  const row = await queryOne<any>(
    "SELECT 1 AS ok FROM school_class_subject WHERE class_id = ? AND teacher_id = ?",
    [classId, userId],
  );
  return !!row;
}

/** Is `userId` the assigned teacher of `subjectId` in `classId`? */
async function isSubjectTeacher(classId: string, subjectId: string, userId: string): Promise<boolean> {
  const row = await queryOne<any>(
    "SELECT 1 AS ok FROM school_class_subject WHERE class_id = ? AND subject_id = ? AND teacher_id = ?",
    [classId, subjectId, userId],
  );
  return !!row;
}

/** Is the subject assigned to the class? */
async function isSubjectAssigned(classId: string, subjectId: string): Promise<boolean> {
  const row = await queryOne<any>(
    "SELECT 1 AS ok FROM school_class_subject WHERE class_id = ? AND subject_id = ?",
    [classId, subjectId],
  );
  return !!row;
}

/** Can `user` read/write attendance for this class? Admin, or a teacher of
 *  the class (homeroom or any subject teacher). Students/parents: no. */
async function canManageClass(classId: string, user: AuthUser): Promise<boolean> {
  if (user.role === "admin") return true;
  if (user.role !== "instructor") return false;
  return isClassTeacher(classId, user.id);
}

/** Can `user` record attendance for this subject in this class? Admin, the
 *  homeroom teacher, or the assigned teacher of that subject in that class. */
async function canRecord(classId: string, subjectId: string, user: AuthUser): Promise<boolean> {
  if (user.role === "admin") return true;
  if (user.role !== "instructor") return false;
  if (await isHomeroom(classId, user.id)) return true;
  return isSubjectTeacher(classId, subjectId, user.id);
}

/** Can `user` view this student's attendance? The student, their parent,
 *  their homeroom teacher, a teacher of their class, or an admin. */
async function canViewStudent(studentId: string, user: AuthUser): Promise<boolean> {
  if (user.role === "admin") return true;
  if (user.role === "student") return String(user.id) === String(studentId);
  if (user.role === "parent") {
    const row = await queryOne<any>(
      "SELECT 1 AS ok FROM school_parent_student WHERE parent_id = ? AND student_id = ?",
      [user.id, studentId],
    );
    return !!row;
  }
  if (user.role !== "instructor") return false;
  const row = await queryOne<any>(
    `SELECT 1 AS ok FROM school_class_student cs
      JOIN school_class sc ON sc.id = cs.class_id
      WHERE cs.student_id = ?
        AND (sc.homeroom_teacher_id = ?
          OR EXISTS (SELECT 1 FROM school_class_subject scs WHERE scs.class_id = sc.id AND scs.teacher_id = ?))`,
    [studentId, user.id, user.id],
  );
  return !!row;
}

function summary(rows: any[]) {
  const counts = { H: 0, S: 0, I: 0, A: 0 };
  for (const r of rows) {
    if (r.status in counts) counts[r.status as AttendanceStatus]++;
  }
  const total = counts.H + counts.S + counts.I + counts.A;
  const percent_present = total > 0 ? Math.round((counts.H / total) * 1000) / 10 : 0;
  return { ...counts, total, percent_present };
}

async function classSubjects(classId: string) {
  return query<any>(
    `SELECT scs.subject_id, s.code AS subject_code, s.name AS subject_name,
        scs.teacher_id, t.name AS teacher_name
      FROM school_class_subject scs
      JOIN school_subject s ON s.id = scs.subject_id
      LEFT JOIN users t ON t.id = scs.teacher_id
      WHERE scs.class_id = ? ORDER BY s.name ASC`,
    [classId],
  );
}

async function classStudents(classId: string) {
  return query<any>(
    `SELECT cs.student_id, u.name AS student_name, u.email AS student_email
      FROM school_class_student cs JOIN users u ON u.id = cs.student_id
      WHERE cs.class_id = ? ORDER BY u.name ASC`,
    [classId],
  );
}

// ---------------------------------------------------------------------------
// Matrix: students of a class with their status for a date + subject
// ---------------------------------------------------------------------------

router.get("/school/classes/:classId/attendance", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const classId = c.req.param("classId") ?? "";
  const cls = await getClass(classId);
  if (!(await canManageClass(classId, user))) {
    throw new AppError(403, "Only a teacher of this class or an admin can view attendance");
  }
  const q = c.req.query();
  const date = q.date ? String(q.date) : todayID();
  if (!isRealDate(date)) throw new AppError(400, "date must be a real date in YYYY-MM-DD form");
  const subjectId = q.subject_id ? String(q.subject_id) : null;
  if (subjectId) await getSubject(subjectId);

  const subjects = await classSubjects(classId);
  const students = await classStudents(classId);
  const rows = await query<any>(
    `SELECT student_id, status, note, DATE_FORMAT(date, '%Y-%m-%d') AS date,
        recorded_by, u.name AS recorded_by_name
      FROM school_attendance a
      LEFT JOIN users u ON u.id = a.recorded_by
      WHERE a.class_id = ? AND a.date = ? ${subjectId ? "AND a.subject_id = ?" : ""}
      ORDER BY a.student_id ASC`,
    subjectId ? [classId, date, subjectId] : [classId, date],
  );
  const byStudent: Record<string, any> = {};
  for (const r of rows) {
    byStudent[String(r.student_id)] = {
      status: r.status,
      note: r.note,
      date: r.date,
      recorded_by: r.recorded_by,
      recorded_by_name: r.recorded_by_name,
    };
  }
  return c.json({
    class: { id: cls.id, name: cls.name, grade: cls.grade },
    date,
    subject_id: subjectId,
    subjects,
    students: students.map((s: any) => ({
      student_id: s.student_id,
      student_name: s.student_name,
      student_email: s.student_email,
      status: byStudent[String(s.student_id)]?.status ?? null,
      note: byStudent[String(s.student_id)]?.note ?? null,
      recorded_by_name: byStudent[String(s.student_id)]?.recorded_by_name ?? null,
    })),
  });
});

// ---------------------------------------------------------------------------
// Save (upsert) a whole meeting's attendance
// ---------------------------------------------------------------------------

const saveSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be in YYYY-MM-DD form"),
  subject_id: z.string().min(1),
  records: z.array(
    z.object({
      student_id: z.string().min(1),
      status: z.enum(["H", "S", "I", "A"]),
      note: z.string().max(255).optional().nullable(),
    }),
  ).min(1),
});

router.post("/school/classes/:classId/attendance", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const classId = c.req.param("classId") ?? "";
  await getClass(classId);
  const body = await c.req.json().catch(() => ({}));
  const parsed = saveSchema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;

  if (!isRealDate(d.date)) throw new AppError(400, "date must be a real date");
  if (d.date > todayID()) throw new AppError(400, "Attendance cannot be recorded for a future date");

  await getSubject(d.subject_id);
  if (!(await isSubjectAssigned(classId, d.subject_id))) {
    throw new AppError(400, "Subject is not assigned to this class");
  }
  if (!(await canRecord(classId, d.subject_id, user))) {
    throw new AppError(403, "Only the homeroom teacher, the subject teacher, or an admin can record attendance for this subject");
  }

  const seen = new Set<string>();
  for (const r of d.records) {
    if (seen.has(String(r.student_id))) {
      throw new AppError(400, "Duplicate student in records");
    }
    seen.add(String(r.student_id));
  }
  const students = await classStudents(classId);
  const inClass = new Set(students.map((s: any) => String(s.student_id)));
  for (const r of d.records) {
    if (!inClass.has(String(r.student_id))) {
      throw new AppError(400, "Every student in records must belong to this class");
    }
  }

  for (const r of d.records) {
    await query(
      `INSERT INTO school_attendance (id, class_id, subject_id, date, student_id, status, note, recorded_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE status = VALUES(status), note = VALUES(note), recorded_by = VALUES(recorded_by)`,
      [crypto.randomUUID(), classId, d.subject_id, d.date, r.student_id, r.status, r.note ?? null, user.id],
    );
  }
  const saved = await query<any>(
    `SELECT a.student_id, u.name AS student_name, a.status, a.note,
        DATE_FORMAT(a.date, '%Y-%m-%d') AS date, rb.name AS recorded_by_name
      FROM school_attendance a
      JOIN users u ON u.id = a.student_id
      LEFT JOIN users rb ON rb.id = a.recorded_by
      WHERE a.class_id = ? AND a.subject_id = ? AND a.date = ?
      ORDER BY u.name ASC`,
    [classId, d.subject_id, d.date],
  );
  return c.json({ class_id: classId, subject_id: d.subject_id, date: d.date, records: saved }, 201);
});

// ---------------------------------------------------------------------------
// Recap: per-student counts for a class in a semester
// ---------------------------------------------------------------------------

router.get("/school/classes/:classId/attendance/recap", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const classId = c.req.param("classId") ?? "";
  const cls = await getClass(classId);
  if (!(await canManageClass(classId, user))) {
    throw new AppError(403, "Only a teacher of this class or an admin can view the attendance recap");
  }
  const semester = await resolveSemester(c);
  const q = c.req.query();
  const subjectId = q.subject_id ? String(q.subject_id) : null;
  if (subjectId) await getSubject(subjectId);

  const students = await classStudents(classId);
  const rows = await query<any>(
    `SELECT student_id, status, COUNT(*) AS n
      FROM school_attendance
      WHERE class_id = ? AND date BETWEEN ? AND ? ${subjectId ? "AND subject_id = ?" : ""}
      GROUP BY student_id, status`,
    subjectId
      ? [classId, semester.start_date, semester.end_date, subjectId]
      : [classId, semester.start_date, semester.end_date],
  );
  const byStudent: Record<string, any[]> = {};
  for (const r of rows) {
    (byStudent[String(r.student_id)] ??= []).push({ status: r.status, count: Number(r.n) });
  }
  return c.json({
    class: { id: cls.id, name: cls.name, grade: cls.grade },
    semester,
    subject_id: subjectId,
    students: students.map((s: any) => {
      const counts = { H: 0, S: 0, I: 0, A: 0 };
      for (const r of byStudent[String(s.student_id)] ?? []) {
        counts[r.status as AttendanceStatus] = r.count;
      }
      const total = counts.H + counts.S + counts.I + counts.A;
      return {
        student_id: s.student_id,
        student_name: s.student_name,
        student_email: s.student_email,
        ...counts,
        total,
        percent_present: total > 0 ? Math.round((counts.H / total) * 1000) / 10 : 0,
      };
    }),
  });
});

// ---------------------------------------------------------------------------
// One student's attendance (self / parent / teacher / admin)
// ---------------------------------------------------------------------------

async function studentAttendance(studentId: string, semester: any) {
  const rows = await query<any>(
    `SELECT DATE_FORMAT(a.date, '%Y-%m-%d') AS date, a.status, a.note,
        s.code AS subject_code, s.name AS subject_name,
        sc.name AS class_name, sc.grade AS class_grade,
        rb.name AS recorded_by_name
      FROM school_attendance a
      JOIN school_subject s ON s.id = a.subject_id
      JOIN school_class sc ON sc.id = a.class_id
      LEFT JOIN users rb ON rb.id = a.recorded_by
      WHERE a.student_id = ? AND a.date BETWEEN ? AND ?
      ORDER BY a.date DESC, s.name ASC`,
    [studentId, semester.start_date, semester.end_date],
  );
  return { rows, summary: summary(rows) };
}

router.get("/school/students/:studentId/attendance", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const studentId = c.req.param("studentId") ?? "";
  const student = await queryOne<any>("SELECT id, name, email, role FROM users WHERE id = ?", [studentId]);
  if (!student) throw new AppError(404, "Student not found");
  if (student.role !== "student") throw new AppError(400, "Only student-role users have attendance");
  if (!(await canViewStudent(studentId, user))) {
    throw new AppError(403, "You cannot view this student's attendance");
  }
  const semester = await resolveSemester(c);
  const { rows, summary: sum } = await studentAttendance(studentId, semester);
  return c.json({
    student: { id: student.id, name: student.name, email: student.email },
    semester,
    summary: sum,
    records: rows,
  });
});

router.get("/school/my-attendance", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  if (user.role !== "student") {
    throw new AppError(403, "Only students can view their own attendance here");
  }
  const student = await queryOne<any>("SELECT id, name, email FROM users WHERE id = ?", [user.id]);
  const semester = await resolveSemester(c);
  const { rows, summary: sum } = await studentAttendance(user.id, semester);
  return c.json({
    student: { id: student.id, name: student.name, email: student.email },
    semester,
    summary: sum,
    records: rows,
  });
});

export default router;
