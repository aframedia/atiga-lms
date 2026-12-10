import { Hono } from "hono";
import { z } from "zod";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { authRequired, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function getAnnouncement(id: string) {
  const a = await queryOne<any>(
    `SELECT a.*, u.name AS author_name, sc.name AS class_name
      FROM school_announcement a
      LEFT JOIN users u ON u.id = a.author_id
      LEFT JOIN school_class sc ON sc.id = a.class_id
      WHERE a.id = ?`,
    [id],
  );
  if (!a) throw new AppError(404, "Announcement not found");
  return a;
}

async function getClass(id: string) {
  const cls = await queryOne<any>("SELECT * FROM school_class WHERE id = ?", [id]);
  if (!cls) throw new AppError(404, "Class not found");
  return cls;
}

/** Class ids whose announcements this user may see. null = all (admin). */
async function visibleClassIds(user: AuthUser): Promise<string[] | null> {
  if (user.role === "admin") return null;
  if (user.role === "instructor") {
    const rows = await query<any>(
      `SELECT id FROM school_class sc
        WHERE sc.homeroom_teacher_id = ?
           OR EXISTS (SELECT 1 FROM school_class_subject scs WHERE scs.class_id = sc.id AND scs.teacher_id = ?)`,
      [user.id, user.id],
    );
    return rows.map((r: any) => String(r.id));
  }
  if (user.role === "student") {
    const rows = await query<any>(
      "SELECT class_id AS id FROM school_class_student WHERE student_id = ?",
      [user.id],
    );
    return rows.map((r: any) => String(r.id));
  }
  // parent: classes of their children
  const rows = await query<any>(
    `SELECT DISTINCT cs.class_id AS id FROM school_class_student cs
      JOIN school_parent_student ps ON ps.student_id = cs.student_id
      WHERE ps.parent_id = ?`,
    [user.id],
  );
  return rows.map((r: any) => String(r.id));
}

function canSee(a: any, visible: string[] | null): boolean {
  if (visible === null) return true;
  if (a.scope === "school") return true;
  return visible.includes(String(a.class_id));
}

/** May this user create an announcement with this scope/class?
 *  Admin: any. Instructor: only scope 'class' for a class they homeroom.
 *  Subject teachers may NOT create announcements. */
async function canCreate(scope: string, classId: string | null, user: AuthUser): Promise<boolean> {
  if (user.role === "admin") return true;
  if (user.role !== "instructor" || scope !== "class" || !classId) return false;
  const row = await queryOne<any>(
    "SELECT 1 AS ok FROM school_class WHERE id = ? AND homeroom_teacher_id = ?",
    [classId, user.id],
  );
  return !!row;
}

const createSchema = z.object({
  title: z.string().min(1).max(200),
  body: z.string().min(1),
  scope: z.enum(["school", "class"]),
  class_id: z.string().optional().nullable(),
  is_pinned: z.boolean().optional(),
});

const patchSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  body: z.string().min(1).optional(),
  scope: z.enum(["school", "class"]).optional(),
  class_id: z.string().optional().nullable(),
  is_pinned: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

router.post("/school/announcements", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const d = createSchema.parse(await c.req.json());
  if (d.scope === "class") {
    if (!d.class_id) throw new AppError(400, "class_id is required for class announcements");
    await getClass(String(d.class_id));
  }
  if (!(await canCreate(d.scope, d.class_id ? String(d.class_id) : null, user))) {
    throw new AppError(403, "Only an admin or the homeroom teacher of the class can create announcements");
  }
  const id = crypto.randomUUID();
  await query(
    `INSERT INTO school_announcement (id, title, body, scope, class_id, author_id, is_pinned)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      d.title,
      d.body,
      d.scope,
      d.scope === "class" ? d.class_id : null,
      user.id,
      d.is_pinned ? 1 : 0,
    ],
  );
  return c.json(await getAnnouncement(id), 201);
});

// ---------------------------------------------------------------------------
// List (newest first, pinned first)
// ---------------------------------------------------------------------------

router.get("/school/announcements", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const q = c.req.query();
  const visible = await visibleClassIds(user);
  const filterClassId = q.class_id ? String(q.class_id) : null;
  if (filterClassId) {
    // The filter must name a class the caller may see (or a school-wide
    // listing still applies: school announcements are visible to everyone).
    const cls = await getClass(filterClassId);
    void cls;
    if (visible !== null && !visible.includes(filterClassId)) {
      // Caller may still see school-wide items; class items are hidden.
      const rows = await query<any>(
        `SELECT a.*, u.name AS author_name, sc.name AS class_name
          FROM school_announcement a
          LEFT JOIN users u ON u.id = a.author_id
          LEFT JOIN school_class sc ON sc.id = a.class_id
          WHERE a.scope = 'school'
          ORDER BY a.is_pinned DESC, a.created_at DESC`,
      );
      return c.json(rows);
    }
  }
  const params: any[] = [];
  let where = "";
  if (visible !== null) {
    if (visible.length === 0) {
      where = "WHERE a.scope = 'school'";
    } else {
      where = "WHERE (a.scope = 'school' OR a.class_id IN (" + visible.map(() => "?").join(",") + "))";
      params.push(...visible);
    }
  }
  if (filterClassId) {
    where += (where ? " AND " : "WHERE ") + "(a.scope = 'school' OR a.class_id = ?)";
    params.push(filterClassId);
  }
  const rows = await query<any>(
    `SELECT a.*, u.name AS author_name, sc.name AS class_name
      FROM school_announcement a
      LEFT JOIN users u ON u.id = a.author_id
      LEFT JOIN school_class sc ON sc.id = a.class_id
      ${where}
      ORDER BY a.is_pinned DESC, a.created_at DESC`,
    params,
  );
  return c.json(rows);
});

// ---------------------------------------------------------------------------
// Single
// ---------------------------------------------------------------------------

router.get("/school/announcements/:id", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const a = await getAnnouncement(c.req.param("id") ?? "");
  const visible = await visibleClassIds(user);
  if (!canSee(a, visible)) throw new AppError(404, "Announcement not found");
  return c.json(a);
});

// ---------------------------------------------------------------------------
// Edit (author or admin; a wali kelas may only keep/move it within classes
// they homeroom, and may not turn it into a school-wide announcement)
// ---------------------------------------------------------------------------

router.patch("/school/announcements/:id", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const a = await getAnnouncement(c.req.param("id") ?? "");
  const isAuthor = String(a.author_id) === String(user.id);
  if (user.role !== "admin" && !isAuthor) {
    throw new AppError(403, "Only the author or an admin can edit announcements");
  }
  const d = patchSchema.parse(await c.req.json());
  const scope = d.scope ?? a.scope;
  const classId = d.scope !== undefined ? (d.scope === "class" ? (d.class_id ?? null) : null) : a.class_id;
  if (scope === "class") {
    if (!classId) throw new AppError(400, "class_id is required for class announcements");
    await getClass(String(classId));
  }
  if (user.role !== "admin") {
    // Non-admin authors must satisfy the create rules for the new target.
    if (!(await canCreate(scope, classId ? String(classId) : null, user))) {
      throw new AppError(403, "You can only keep announcements within classes you homeroom");
    }
  }
  await query(
    `UPDATE school_announcement SET
        title = ?, body = ?, scope = ?, class_id = ?, is_pinned = ?
      WHERE id = ?`,
    [
      d.title ?? a.title,
      d.body ?? a.body,
      scope,
      scope === "class" ? classId : null,
      d.is_pinned !== undefined ? (d.is_pinned ? 1 : 0) : a.is_pinned,
      a.id,
    ],
  );
  return c.json(await getAnnouncement(a.id));
});

// ---------------------------------------------------------------------------
// Delete (author or admin)
// ---------------------------------------------------------------------------

router.delete("/school/announcements/:id", authRequired, async (c) => {
  const user = c.get("user") as AuthUser;
  const a = await getAnnouncement(c.req.param("id") ?? "");
  const isAuthor = String(a.author_id) === String(user.id);
  if (user.role !== "admin" && !isAuthor) {
    throw new AppError(403, "Only the author or an admin can delete announcements");
  }
  await query("DELETE FROM school_announcement WHERE id = ?", [a.id]);
  return c.json({ deleted: true });
});

export default router;
