import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { pingDb } from "./db";
import { AppError } from "./utils/errors";
import authRoutes from "./routes/auth";
import coursesRoutes from "./routes/courses";
import chaptersRoutes from "./routes/chapters";
import lessonsRoutes from "./routes/lessons";
import enrollmentsRoutes from "./routes/enrollments";
import progressRoutes from "./routes/progress";
import quizzesRoutes from "./routes/quizzes";
import assignmentsRoutes from "./routes/assignments";
import batchesRoutes from "./routes/batches";
import liveClassesRoutes from "./routes/live-classes";
import discussionsRoutes from "./routes/discussions";
import uploadsRoutes from "./routes/uploads";
import certificatesRoutes from "./routes/certificates";
import reviewsRoutes from "./routes/reviews";
import programsRoutes from "./routes/programs";
import categoriesRoutes from "./routes/categories";
import statsRoutes from "./routes/stats";
import aiRoutes from "./routes/ai";
import schoolRoutes from "./routes/school";
import attendanceRoutes from "./routes/attendance";
import gradesRoutes from "./routes/grades";
import announcementsRoutes from "./routes/announcements";

const app = new Hono();

const allowedOrigins = new Set([
  "http://localhost:5173",
  process.env.VITE_ORIGIN,
  process.env.FRONTEND_URL,
  process.env.CORS_ORIGIN,
].filter(Boolean) as string[]);

app.use(logger());
app.use(
  "*",
  cors({
    origin: (origin) => {
      if (!origin) return "http://localhost:5173";
      if (allowedOrigins.has(origin)) return origin;
      // allow any localhost origin in dev
      if (origin.startsWith("http://localhost:") || origin.startsWith("http://127.0.0.1:")) return origin;
      return "http://localhost:5173";
    },
    credentials: true,
  }),
);

app.get("/health", async (c) => {
  let db: "connected" | "unavailable" = "unavailable";
  try {
    const ok = await Promise.race([
      pingDb(),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 2000)),
    ]);
    db = ok ? "connected" : "unavailable";
  } catch {
    db = "unavailable";
  }
  return c.json({ status: "ok", db });
});

app.route("/api/auth", authRoutes);
app.route("/api/courses", coursesRoutes);
app.route("/api", chaptersRoutes);
app.route("/api", lessonsRoutes);
app.route("/api", enrollmentsRoutes);
app.route("/api", progressRoutes);
app.route("/api", quizzesRoutes);
app.route("/api", assignmentsRoutes);
app.route("/api", batchesRoutes);
app.route("/api", liveClassesRoutes);
app.route("/api", discussionsRoutes);
// uploads.ts defines both /api/uploads* and /uploads/:name, so mount at root.
app.route("/", uploadsRoutes);
app.route("/api", certificatesRoutes);
app.route("/api", reviewsRoutes);
app.route("/api", programsRoutes);
app.route("/api", categoriesRoutes);
app.route("/api", statsRoutes);
app.route("/api", aiRoutes);
app.route("/api", schoolRoutes);
app.route("/api", attendanceRoutes);
app.route("/api", gradesRoutes);
app.route("/api", announcementsRoutes);

app.notFound((c) => c.json({ error: "Not found" }, 404));

app.onError((err, c) => {
  if (err instanceof AppError) return c.json({ error: err.message }, err.status as any);
  // mysql2 surfaces a down DB as an AggregateError with an empty message and
  // code ECONNREFUSED (one sub-error per localhost address). Logging the
  // Error object would dump both full stacks to the console, so log one line.
  const code = (err as any)?.code as string | undefined;
  const isDbDown =
    code === "ECONNREFUSED" ||
    code === "ENOTFOUND" ||
    code === "ER_ACCESS_DENIED_ERROR" ||
    code === "ER_BAD_DB_ERROR" ||
    err?.name === "AggregateError";
  if (isDbDown) {
    console.error(`[api] Database unavailable (${code || "AggregateError"}): MariaDB is not reachable. Start it natively (see README) and check DATABASE_URL/DB_* in .env.`);
    return c.json(
      { error: "Database unavailable: MariaDB is not reachable. Start MariaDB and check your .env database settings." },
      503,
    );
  }
  console.error(`[api] ${err?.name || "Error"}: ${err?.message || String(err)}`);
  return c.json({ error: err?.message || "Internal server error" }, 500);
});

const port = Number(process.env.PORT || 3000);
console.log(`LMS backend listening on http://localhost:${port}`);

export default { port, fetch: app.fetch };
