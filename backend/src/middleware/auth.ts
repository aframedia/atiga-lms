import type { Context, Next } from "hono";
import jwt from "jsonwebtoken";
import { AppError } from "../utils/errors";

export interface AuthUser {
  id: string;
  email: string;
  role: string;
  name: string;
}

export type AuthedContext = Context<{ Variables: { user: AuthUser } }>;

export function getJwtSecret(): string {
  return process.env.JWT_SECRET || "dev-secret-change-me";
}

export function signToken(user: AuthUser): string {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name },
    getJwtSecret(),
    { expiresIn: "7d" },
  );
}

export function getToken(c: Context): string | null {
  const h = c.req.header("Authorization") || "";
  if (h.startsWith("Bearer ")) return h.slice(7);
  return null;
}

export function verifyToken(token: string): AuthUser {
  const decoded = jwt.verify(token, getJwtSecret()) as any;
  return { id: String(decoded.id), email: String(decoded.email), role: String(decoded.role), name: String(decoded.name || "") };
}

export async function authRequired(c: Context, next: Next) {
  const token = getToken(c);
  if (!token) throw new AppError(401, "Missing Authorization token");
  try {
    const user = verifyToken(token);
    c.set("user", user);
  } catch {
    throw new AppError(401, "Invalid or expired token");
  }
  await next();
}

export function requireRole(...roles: string[]) {
  return async (c: Context, next: Next) => {
    const user = c.get("user") as AuthUser | undefined;
    if (!user) throw new AppError(401, "Authentication required");
    if (!roles.includes(user.role)) throw new AppError(403, "Forbidden: insufficient role");
    await next();
  };
}

export function optionalAuth(c: Context, _next: Next) {
  const token = getToken(c);
  if (token) {
    try {
      c.set("user", verifyToken(token));
    } catch {
      // ignore invalid optional token
    }
  }
  return _next();
}
