import mysql from "mysql2/promise";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
// src/ -> repo root is ../../ from src/
const repoRoot = join(__dirname, "..", "..");
const migrationsDir = join(repoRoot, "db", "migrations");
const seedFile = join(repoRoot, "db", "seed.sql");

function dbConfig(withDatabase: boolean) {
  const url = process.env.DATABASE_URL;
  if (url) {
    const u = new URL(url);
    return {
      host: u.hostname || "localhost",
      port: Number(u.port || 3306),
      user: decodeURIComponent(u.username || "root"),
      password: decodeURIComponent(u.password || ""),
      ...(withDatabase ? { database: decodeURIComponent(u.pathname.replace(/^\//, "") || "lms") } : {}),
    };
  }
  return {
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    ...(withDatabase ? { database: process.env.DB_NAME || "lms" } : {}),
  };
}

function dbName(): string {
  if (process.env.DATABASE_URL) {
    const u = new URL(process.env.DATABASE_URL);
    return decodeURIComponent(u.pathname.replace(/^\//, "") || "lms");
  }
  return process.env.DB_NAME || "lms";
}

async function runFile(filePath: string, label: string) {
  if (!existsSync(filePath)) {
    console.error(`${label}: file not found: ${filePath}`);
    process.exit(1);
  }
  const sql = readFileSync(filePath, "utf8");
  // Ensure the database exists first, using a connection without a database selected.
  const admin = await mysql.createConnection(dbConfig(false));
  try {
    await admin.query(`CREATE DATABASE IF NOT EXISTS \`${dbName()}\``);
  } finally {
    await admin.end();
  }
  const seedPool = mysql.createPool({ ...dbConfig(true), multipleStatements: true, waitForConnections: true, connectionLimit: 5, queueLimit: 0 });
  try {
    await seedPool.query(sql);
    console.log(`${label}: OK (${filePath})`);
  } finally {
    await seedPool.end();
  }
}

async function main() {
  const cmd = process.argv[2];
  try {
    if (cmd === "migrate") {
      await runFile(join(migrationsDir, "001_init.sql"), "migrate");
      await runFile(join(migrationsDir, "002_discussions_uploads.sql"), "migrate");
      await runFile(join(migrationsDir, "003_payments_coupons.sql"), "migrate");
      await runFile(join(migrationsDir, "004_ai_features.sql"), "migrate");
      await runFile(join(migrationsDir, "005_school_foundation.sql"), "migrate");
      await runFile(join(migrationsDir, "006_remove_payments_graduate_profile.sql"), "migrate");
      await runFile(join(migrationsDir, "007_attendance.sql"), "migrate");
      await runFile(join(migrationsDir, "008_grades_rapor.sql"), "migrate");
      await runFile(join(migrationsDir, "009_announcements.sql"), "migrate");
      console.log("Migration complete.");
    } else if (cmd === "seed") {
      await runFile(seedFile, "seed");
      console.log("Seed complete.");
    } else {
      console.error("Usage: bun run src/seed.ts <migrate|seed>");
      process.exit(1);
    }
  } catch (err: any) {
    const msg = err?.message || String(err);
    console.error(`MariaDB not reachable: ${msg}`);
    console.error("Hint: make sure MariaDB/MySQL is running and DATABASE_URL (or DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME) points at it, e.g. DATABASE_URL=mysql://root:password@localhost:3306/lms");
    process.exit(1);
  }
}

main();
