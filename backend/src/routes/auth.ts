import { Hono } from "hono";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { query, queryOne } from "../db";
import { AppError } from "../utils/errors";
import { authRequired, signToken, type AuthUser } from "../middleware/auth";

const router = new Hono<{ Variables: { user: AuthUser } }>();

const registerSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(["student", "instructor"]).optional().default("student"),
});

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

function publicUser(u: any) {
  const { password_hash, ...rest } = u;
  return rest;
}

router.post("/register", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const { name, email, password, role } = parsed.data;
  const existing = await queryOne("SELECT id FROM users WHERE email = ?", [email]);
  if (existing) throw new AppError(409, "Email already registered");
  const hash = await bcrypt.hash(password, 10);
  const id = crypto.randomUUID();
  await query("INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)", [id, name, email, hash, role]);
  const user = await queryOne<any>("SELECT id, name, email, role, bio, avatar_url, created_at, updated_at FROM users WHERE id = ?", [id]);
  const authUser: AuthUser = { id, email, role, name };
  return c.json({ user: publicUser(user ?? authUser), token: signToken(authUser) }, 201);
});

router.post("/login", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues.map((i) => i.message).join("; "));
  const user = await queryOne<any>("SELECT * FROM users WHERE email = ?", [parsed.data.email]);
  if (!user) throw new AppError(401, "Invalid email or password");
  const ok = await bcrypt.compare(parsed.data.password, user.password_hash);
  if (!ok) throw new AppError(401, "Invalid email or password");
  const authUser: AuthUser = { id: user.id, email: user.email, role: user.role, name: user.name };
  return c.json({ user: publicUser(user), token: signToken(authUser) });
});

router.get("/me", authRequired, async (c) => {
  const me = c.get("user") as AuthUser;
  const user = await queryOne<any>("SELECT id, name, email, role, bio, avatar_url, created_at, updated_at FROM users WHERE id = ?", [me.id]);
  if (!user) throw new AppError(404, "User not found");
  return c.json({ user });
});

export default router;
