import { Hono } from "hono";
import { z } from "zod";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { authRequired, type AuthUser } from "../middleware/auth";
import { buildRaporPdf } from "../utils/rapor-pdf";

const router = new Hono<{ Variables: { user: AuthUser } }>();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export const GRADE_CATEGORIES = ["tugas", "kuis", "uts", "uas"] as const;
export type GradeCategory = (typeof GRADE_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<GradeCategory, string> = {
  tugas: "Tugas",
  kuis: "Kuis",
  uts: "UTS",
  uas: "UAS",
};

/** Fixed weights per category (documented in the UI as well). */
export const GRADE_WEIGHTS: Record<GradeCategory, number> = {
  tugas: 0.3,
  kuis: 0.2,
  uts: 0.2,
  uas: 0.3,
};

export function predicateFor(finalScore: number, kkm: number): string {
  if (finalScore >= 90) return "A";
  if (finalScore >= 80) return "B";
  if (finalScore >= kkm) return "C";
  return "D";
}

export function descriptionFor(predicate: string, subjectName: string): string {
  switch (predicate) {
    case "A":
      return `Menunjukkan penguasaan materi ${subjectName} dengan sangat baik.`;
    case "B":
      return `Menguasai materi ${subjectName} dengan baik.`;
    case "C":
      return `Cukup menguasai materi ${subjectName}; masih perlu peningkatan pada beberapa bagian.`;
    default:
      return `Perlu bimbingan lebih lanjut dalam ${subjectName}.`;
  }
}

/**
 * Final score for one subject in one semester. Averages the scores within
 * each category first (as a percentage of max_score), then applies the
 * weights; categories with no grades are skipped and the remaining weights
 * are renormalised. Returns null when there are no grades at all.
 */
export function computeFinal(
  grades: Array<{ category: string; score: number | string; max_score: number | string }>,
): { final: number | null; categories: Record<GradeCategory, number | null> } {
  const byCat: Record<string, number[]> = {};
  for (const g of grades) {
    const max = Number(g.max_score);
    const pct = max > 0 ? (Number(g.score) / max) * 100 : 0;
    (byCat[g.category] ??= []).push(pct);
  }
  let weighted = 0;
  let weightSum = 0;
  const categories: Record<GradeCategory, number | null> = { tugas: null, kuis: null, uts: null, uas: null };
  for (const cat of GRADE_CATEGORIES) {
    const arr = byCat[cat];
    if (arr && arr.length) {
      const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
      categories[cat] = Math.round(avg * 10) / 10;
      weighted += avg * GRADE_WEIGHTS[cat];
      weightSum += GRADE_WEIGHTS[cat];
    }
  }
  const final = weightSum > 0 ? Math.round((weighted / weightSum) * 10) / 10 : null;
  return { final, categories };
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
    "SELECT id, academic_year_id, name, DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date, DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date, is_active, (SELECT name FROM school_academic_year WHERE id = school_semester.academic_year_id) AS academic_year_name FROM school_semester WHERE id = ?",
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
    "SELECT id, academic_year_id, name, DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date, DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date, is_active, (SELECT name FROM school_academic_year WHERE id = school_semester.academic_year_id) AS academic_year_name FROM school_semester WHERE is_active = 1 ORDER BY start_date DESC, name DESC LIMIT 1",
  );
  if (!sem) throw new AppError(400, "No active semester — an admin must activate one first");
  return sem;
}

async function isHomeroom(classId: string, userId: string): Promise<boolean> {
  const row = await queryOne<any>(
    "SELECT 1 AS ok FROM school_class WHERE id = ? AND homeroom_teacher_id = ?",
    [classId, userId],
  );
  return !!row;
}

async function isClassTeacher(classId: string, userId: string): Promise<boolean> {
  if (await isHomeroom(classId, userId)) return true;
  const row = await queryOne<any>(
    "SELECT 1 AS ok FROM school_class_subject WHERE class_id = ? AND teacher_id = ?",
    [classId, userId],
  );
  return !!row;
}

async function isSubjectTeacher(classId: string, subjectId: string, userId: string): Promise<boolean> {
  const row = await queryOne<any>(
    "SELECT 1 AS ok FROM school_class_subject WHERE class_id = ? AND subject_id = ? AND teacher_id = ?",
    [classId, subjectId, userId],
  );
  return !!row;
}

async function isSubjectAssigned(classId: string, subjectId: string): Promise<boolean> {
  const row = await queryOne<any>(
    "SELECT 1 AS ok FROM school_class_subject WHERE class_id = ? AND subject_id = ?",
    [classId, subjectId],
  );
  return !!row;
}

/** Can `user` read/write grades for this class? Admin, or a teacher of
 *  the class (homeroom or any subject teacher). Students/parents: no. */
async function canManageClass(classId: string, user: AuthUser): Promise<boolean> {
  if (user.role === "admin") return true;
  if (user.role !== "instructor") return false;
  return isClassTeacher(classId, user.id);
}

/** Can `user` record grades for this subject in this class? Admin, the
 *  homeroom teacher, or the assigned teacher of that subject in that class. */
async function canRecord(classId: string, subjectId: string, user: AuthUser): Promise<boolean> {
  if (user.role === "admin") return true;
  if (user.role !== "instructor") return false;
  if (await isHomeroom(classId, user.id)) return true;
  return isSubjectTeacher(classId, subjectId, user.id);
}

/** Can `user` view this student's rapor? The student, their parent, a
 *  teacher of their class (homeroom or subject teacher), or an admin. */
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

async function classSubjects(classId: string) {
  return query<any>(
    `SELECT scs.subject_id, s.code AS subject_code, s.name AS subject_name, s.kkm,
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

/** The class a student belongs to in a semester's academic year. */
async function studentClass(studentId: string, semester: any) {
  return queryOne<any>(
    `SELECT sc.*, y.name AS academic_year_name, ht.name AS homeroom_teacher_name
      FROM school_class_student cs
      JOIN school_class sc ON sc.id = cs.class_id
      JOIN school_academic_year y ON y.id = sc.academic_year_id
      LEFT JOIN users ht ON ht.id = sc.homeroom_teacher_id
      WHERE cs.student_id = ? AND sc.academic_year_id = ?
      ORDER BY sc.grade ASC LIMIT 1`,
    [studentId, semester.academic_year_id],
  );
}

// ---------------------------------------------------------------------------
// Grade matrix: students of a class with their grade rows for a filter
// ---------------------------------------------------------------------------

router.get("/school/classes/:classId/grades", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const classId = c.req.param("classId") ?? "";
  const cls = await getClass(classId);
  if (!(await canManageClass(classId, user))) {
    throw new AppError(403, "Only a teacher of this class or an admin can view grades");
  }
  const q = c.req.query();
  const semester = await resolveSemester(c);
  const subjectId = q.subject_id ? String(q.subject_id) : null;
  const category = q.category ? String(q.category) : null;
  if (subjectId) await getSubject(subjectId);
  if (category && !(GRADE_CATEGORIES as readonly string[]).includes(category)) {
    throw new AppError(400, "category must be one of tugas, kuis, uts, uas");
  }

  const subjects = await classSubjects(classId);
  const students = await classStudents(classId);
  const rows = await query<any>(
    `SELECT g.*, rb.name AS recorded_by_name
      FROM school_grade g
      LEFT JOIN users rb ON rb.id = g.recorded_by
      WHERE g.class_id = ? AND g.semester_id = ? ${subjectId ? "AND g.subject_id = ?" : ""} ${category ? "AND g.category = ?" : ""}
      ORDER BY g.student_id ASC, g.category ASC, g.title ASC`,
    [classId, semester.id, ...(subjectId ? [subjectId] : []), ...(category ? [category] : [])],
  );
  const byStudent: Record<string, any[]> = {};
  for (const r of rows) {
    (byStudent[String(r.student_id)] ??= []).push({
      id: r.id,
      subject_id: r.subject_id,
      category: r.category,
      title: r.title,
      score: Number(r.score),
      max_score: Number(r.max_score),
      recorded_by: r.recorded_by,
      recorded_by_name: r.recorded_by_name,
    });
  }
  return c.json({
    class: { id: cls.id, name: cls.name, grade: cls.grade },
    semester,
    subject_id: subjectId,
    category,
    subjects,
    students: students.map((s: any) => ({
      student_id: s.student_id,
      student_name: s.student_name,
      student_email: s.student_email,
      grades: byStudent[String(s.student_id)] ?? [],
    })),
  });
});

// ---------------------------------------------------------------------------
// Save (upsert) a whole grade entry: one category + title for many students
// ---------------------------------------------------------------------------

const saveSchema = z.object({
  semester_id: z.string().min(1),
  subject_id: z.string().min(1),
  category: z.enum(["tugas", "kuis", "uts", "uas"]),
  title: z.string().trim().min(1).max(100),
  grades: z.array(
    z.object({
      student_id: z.string().min(1),
      score: z.number().finite(),
      max_score: z.number().positive().optional(),
    }),
  ).min(1),
});

router.post("/school/classes/:classId/grades", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const classId = c.req.param("classId") ?? "";
  await getClass(classId);
  const body = await c.req.json().catch(() => ({}));
  const parsed = saveSchema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const d = parsed.data;

  await getSemester(d.semester_id);
  await getSubject(d.subject_id);
  if (!(await isSubjectAssigned(classId, d.subject_id))) {
    throw new AppError(400, "Subject is not assigned to this class");
  }
  if (!(await canRecord(classId, d.subject_id, user))) {
    throw new AppError(403, "Only the homeroom teacher, the subject teacher, or an admin can record grades for this subject");
  }

  const seen = new Set<string>();
  for (const g of d.grades) {
    if (seen.has(String(g.student_id))) throw new AppError(400, "Duplicate student in grades");
    seen.add(String(g.student_id));
    const max = g.max_score ?? 100;
    if (g.score < 0 || g.score > max) {
      throw new AppError(400, "Score must be between 0 and max_score");
    }
  }
  const students = await classStudents(classId);
  const inClass = new Set(students.map((s: any) => String(s.student_id)));
  for (const g of d.grades) {
    if (!inClass.has(String(g.student_id))) {
      throw new AppError(400, "Every student in grades must belong to this class");
    }
  }

  for (const g of d.grades) {
    const max = g.max_score ?? 100;
    await query(
      `INSERT INTO school_grade (id, class_id, subject_id, semester_id, student_id, category, title, score, max_score, recorded_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE score = VALUES(score), max_score = VALUES(max_score), recorded_by = VALUES(recorded_by)`,
      [crypto.randomUUID(), classId, d.subject_id, d.semester_id, g.student_id, d.category, d.title, g.score, max, user.id],
    );
  }
  const saved = await query<any>(
    `SELECT g.*, u.name AS student_name, rb.name AS recorded_by_name
      FROM school_grade g
      JOIN users u ON u.id = g.student_id
      LEFT JOIN users rb ON rb.id = g.recorded_by
      WHERE g.class_id = ? AND g.subject_id = ? AND g.semester_id = ? AND g.category = ? AND g.title = ?
      ORDER BY u.name ASC`,
    [classId, d.subject_id, d.semester_id, d.category, d.title],
  );
  return c.json({
    class_id: classId,
    subject_id: d.subject_id,
    semester_id: d.semester_id,
    category: d.category,
    title: d.title,
    grades: saved.map((r: any) => ({
      id: r.id,
      student_id: r.student_id,
      student_name: r.student_name,
      score: Number(r.score),
      max_score: Number(r.max_score),
      recorded_by_name: r.recorded_by_name,
    })),
  }, 201);
});

// ---------------------------------------------------------------------------
// Delete one grade row
// ---------------------------------------------------------------------------

router.delete("/school/grades/:id", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const id = c.req.param("id") ?? "";
  const row = await queryOne<any>("SELECT * FROM school_grade WHERE id = ?", [id]);
  if (!row) throw new AppError(404, "Grade not found");
  if (!(await canRecord(row.class_id, row.subject_id, user))) {
    throw new AppError(403, "Only the homeroom teacher, the subject teacher, or an admin can delete this grade");
  }
  await query("DELETE FROM school_grade WHERE id = ?", [id]);
  return c.json({ deleted: true, id });
});

// ---------------------------------------------------------------------------
// Final scores: per student x subject, weighted, with predicate + tuntas
// ---------------------------------------------------------------------------

router.get("/school/classes/:classId/final-scores", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const classId = c.req.param("classId") ?? "";
  const cls = await getClass(classId);
  if (!(await canManageClass(classId, user))) {
    throw new AppError(403, "Only a teacher of this class or an admin can view final scores");
  }
  const semester = await resolveSemester(c);
  const subjects = await classSubjects(classId);
  const students = await classStudents(classId);
  const rows = await query<any>(
    `SELECT student_id, subject_id, category, score, max_score
      FROM school_grade WHERE class_id = ? AND semester_id = ?`,
    [classId, semester.id],
  );
  const byStudentSubject: Record<string, any[]> = {};
  for (const r of rows) {
    const key = `${r.student_id}|${r.subject_id}`;
    (byStudentSubject[key] ??= []).push(r);
  }
  return c.json({
    class: { id: cls.id, name: cls.name, grade: cls.grade },
    semester,
    weights: GRADE_WEIGHTS,
    subjects: subjects.map((s: any) => ({
      subject_id: s.subject_id,
      subject_code: s.subject_code,
      subject_name: s.subject_name,
      kkm: Number(s.kkm ?? 75),
      teacher_name: s.teacher_name,
    })),
    students: students.map((s: any) => ({
      student_id: s.student_id,
      student_name: s.student_name,
      student_email: s.student_email,
      subjects: subjects.map((sub: any) => {
        const kkm = Number(sub.kkm ?? 75);
        const { final, categories } = computeFinal(byStudentSubject[`${s.student_id}|${sub.subject_id}`] ?? []);
        const predicate = final === null ? null : predicateFor(final, kkm);
        return {
          subject_id: sub.subject_id,
          subject_code: sub.subject_code,
          subject_name: sub.subject_name,
          kkm,
          final,
          predicate,
          description: final === null ? null : descriptionFor(predicate!, sub.subject_name),
          tuntas: final === null ? null : final >= kkm,
          categories,
        };
      }),
    })),
  });
});

// ---------------------------------------------------------------------------
// Rapor data for one student
// ---------------------------------------------------------------------------

async function raporData(studentId: string, semester: any) {
  const student = await queryOne<any>("SELECT id, name, email, role FROM users WHERE id = ?", [studentId]);
  if (!student) throw new AppError(404, "Student not found");
  if (student.role !== "student") throw new AppError(400, "Only student-role users have a rapor");
  const cls = await studentClass(studentId, semester);
  if (!cls) throw new AppError(404, "Student is not in a class for this academic year");

  const subjects = await classSubjects(cls.id);
  const gradeRows = await query<any>(
    `SELECT subject_id, category, score, max_score
      FROM school_grade WHERE student_id = ? AND semester_id = ? AND class_id = ?`,
    [studentId, semester.id, cls.id],
  );
  const bySubject: Record<string, any[]> = {};
  for (const r of gradeRows) (bySubject[String(r.subject_id)] ??= []).push(r);

  const subjectResults = subjects.map((sub: any) => {
    const kkm = Number(sub.kkm ?? 75);
    const { final, categories } = computeFinal(bySubject[String(sub.subject_id)] ?? []);
    const predicate = final === null ? null : predicateFor(final, kkm);
    return {
      subject_id: sub.subject_id,
      subject_code: sub.subject_code,
      subject_name: sub.subject_name,
      kkm,
      teacher_name: sub.teacher_name,
      final,
      predicate,
      description: final === null ? "Belum ada nilai pada semester ini." : descriptionFor(predicate!, sub.subject_name),
      tuntas: final === null ? null : final >= kkm,
      categories,
    };
  });

  const attRows = await query<any>(
    `SELECT status FROM school_attendance
      WHERE student_id = ? AND date BETWEEN ? AND ?`,
    [studentId, semester.start_date, semester.end_date],
  );
  const attendance = { H: 0, S: 0, I: 0, A: 0, total: 0, percent_present: 0 };
  for (const r of attRows) {
    if (r.status in attendance) (attendance as any)[r.status]++;
  }
  attendance.total = attendance.H + attendance.S + attendance.I + attendance.A;
  attendance.percent_present = attendance.total > 0
    ? Math.round((attendance.H / attendance.total) * 1000) / 10
    : 0;

  const dimensions = await query<any>(
    "SELECT * FROM school_graduate_profile_dimension ORDER BY idx ASC, name ASC",
  );
  const assessments = await query<any>(
    `SELECT dimension_id, level FROM school_graduate_profile_assessment
      WHERE student_id = ? AND semester_id = ?`,
    [studentId, semester.id],
  );
  const levelByDim: Record<string, string> = {};
  for (const a of assessments) levelByDim[String(a.dimension_id)] = a.level;
  const GP_LABELS: Record<string, string> = {
    MB: "Mulai Berkembang",
    SB: "Sedang Berkembang",
    BSH: "Berkembang Sesuai Harapan",
    SAB: "Sangat Berkembang",
  };

  return {
    student: { id: student.id, name: student.name, email: student.email },
    class: {
      id: cls.id,
      name: cls.name,
      grade: cls.grade,
      academic_year_name: cls.academic_year_name,
      homeroom_teacher_name: cls.homeroom_teacher_name,
    },
    semester: { ...semester, academic_year_name: semester.academic_year_name },
    subjects: subjectResults,
    attendance,
    graduate_profile: dimensions.map((dim: any) => ({
      id: dim.id,
      code: dim.code,
      name: dim.name,
      description: dim.description,
      level: levelByDim[String(dim.id)] ?? null,
      level_label: levelByDim[String(dim.id)] ? GP_LABELS[levelByDim[String(dim.id)]] ?? null : null,
    })),
  };
}

router.get("/school/students/:studentId/rapor", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const studentId = c.req.param("studentId") ?? "";
  if (!(await canViewStudent(studentId, user))) {
    throw new AppError(403, "You cannot view this student's rapor");
  }
  const semester = await resolveSemester(c);
  return c.json(await raporData(studentId, semester));
});

// ---------------------------------------------------------------------------
// Rapor PDF (registered after /rapor so "rapor.pdf" is not a student id —
// the routes are distinct paths, but keep the pdf handler next to its data)
// ---------------------------------------------------------------------------

// In-memory cache of generated PDFs, keyed by student + semester + a marker
// of the latest update across grades, attendance, and Profil Lulusan rows.
const raporPdfCache = new Map<string, { key: string; bytes: Uint8Array }>();

async function raporMarker(studentId: string, semester: any): Promise<string> {
  const row = await queryOne<any>(
    `SELECT MAX(u) AS m, SUM(n) AS n FROM (
        SELECT MAX(updated_at) AS u, COUNT(*) AS n FROM school_grade WHERE student_id = ? AND semester_id = ?
        UNION ALL SELECT MAX(updated_at), COUNT(*) FROM school_attendance WHERE student_id = ? AND date BETWEEN ? AND ?
        UNION ALL SELECT MAX(assessed_at), COUNT(*) FROM school_graduate_profile_assessment WHERE student_id = ? AND semester_id = ?
      ) t`,
    [studentId, semester.id, studentId, semester.start_date, semester.end_date, studentId, semester.id],
  );
  return `${String(row?.m ?? "")}|${Number(row?.n ?? 0)}`;
}

function raporFileName(studentName: string, semesterName: string): string {
  const slug = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "siswa";
  return `rapor-${slug(studentName)}-${slug(semesterName)}.pdf`;
}

router.get("/school/students/:studentId/rapor.pdf", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const studentId = c.req.param("studentId") ?? "";
  if (!(await canViewStudent(studentId, user))) {
    throw new AppError(403, "You cannot view this student's rapor");
  }
  const semester = await resolveSemester(c);
  const data = await raporData(studentId, semester);
  const marker = await raporMarker(studentId, semester);
  const cacheKey = `${studentId}|${semester.id}|${marker}`;
  let bytes = raporPdfCache.get(studentId)?.key === cacheKey
    ? raporPdfCache.get(studentId)!.bytes
    : undefined;
  if (!bytes) {
    bytes = await buildRaporPdf({
      studentName: data.student.name,
      className: data.class.name,
      classGrade: data.class.grade,
      semesterName: semester.name,
      academicYearName: semester.academic_year_name || data.class.academic_year_name || "",
      homeroomTeacherName: data.class.homeroom_teacher_name,
      subjects: data.subjects.map((s: any) => ({
        subject_code: s.subject_code,
        subject_name: s.subject_name,
        kkm: s.kkm,
        final: s.final,
        predicate: s.predicate,
        description: s.description,
      })),
      attendance: data.attendance,
      graduateProfile: data.graduate_profile,
    });
    raporPdfCache.set(studentId, { key: cacheKey, bytes });
  }
  return new Response(bytes as any, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${raporFileName(data.student.name, semester.name)}"`,
      "Content-Length": String(bytes.length),
    },
  });
});

export default router;
