import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { EMAIL_PATTERN } from "./lib/errors.js";
import { hashPassword, validatePassword } from "./lib/security.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createPool(env = process.env) {
  return new pg.Pool(env.DATABASE_URL ? { connectionString: env.DATABASE_URL } : {
    host: env.PGHOST || "localhost",
    port: Number(env.PGPORT || 5432),
    user: env.PGUSER || "papertrail",
    password: env.PGPASSWORD || "papertrail-dev",
    database: env.PGDATABASE || "papertrail"
  });
}

export async function migrate(pool) {
  await pool.query(await fs.readFile(path.join(__dirname, "../migrations/001_auth.sql"), "utf8"));
}

/** Creates the first administrator when BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD are set. */
export async function bootstrapAdmin(pool, env = process.env) {
  const { BOOTSTRAP_ADMIN_EMAIL: email, BOOTSTRAP_ADMIN_PASSWORD: password } = env;
  if (!email && !password) return;
  if (!email || !password || !EMAIL_PATTERN.test(email) || !validatePassword(password)) {
    throw new Error("Set both BOOTSTRAP_ADMIN_EMAIL and a strong BOOTSTRAP_ADMIN_PASSWORD to bootstrap the first admin.");
  }
  await pool.query(
    `INSERT INTO users (id, email, password_hash, role, full_name, date_of_birth, place_of_birth, gender, phone, region, email_verified)
     VALUES ($1, $2, $3, 'admin', 'Platform Administrator', '1970-01-01', 'Not applicable', 'Not specified', 'Not specified', 'Not specified', true)
     ON CONFLICT (email) DO NOTHING`,
    [randomUUID(), email.toLowerCase(), await hashPassword(password)]
  );
}
