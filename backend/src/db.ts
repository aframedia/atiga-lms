import mysql from "mysql2/promise";

function parseDatabaseUrl(url: string) {
  const u = new URL(url);
  return {
    host: u.hostname || "localhost",
    port: Number(u.port || 3306),
    user: decodeURIComponent(u.username || "root"),
    password: decodeURIComponent(u.password || ""),
    database: decodeURIComponent(u.pathname.replace(/^\//, "") || "lms"),
  };
}

function poolConfig() {
  const url = process.env.DATABASE_URL;
  const base = url
    ? parseDatabaseUrl(url)
    : {
        host: process.env.DB_HOST || "localhost",
        port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER || "root",
        password: process.env.DB_PASSWORD || "",
        database: process.env.DB_NAME || "lms",
      };
  return { ...base, waitForConnections: true, connectionLimit: 10, queueLimit: 0 };
}

export const pool = mysql.createPool(poolConfig());

export async function query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  const [rows] = await pool.query(sql, params);
  return rows as T[];
}

export async function queryOne<T = any>(sql: string, params: any[] = []): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

export async function getConnection() {
  return pool.getConnection();
}

export async function pingDb(): Promise<boolean> {
  try {
    const conn = await pool.getConnection();
    try {
      await conn.ping();
      return true;
    } finally {
      conn.release();
    }
  } catch {
    return false;
  }
}
