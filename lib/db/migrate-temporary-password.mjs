import pg from "pg";
import { readFile } from "node:fs/promises";

// Scoped, additive migration only: do not diff unrelated shared database tables.
const pool = new pg.Pool({ connectionString: process.env.SHARED_DATABASE_URL || process.env.DATABASE_URL });
try {
  await pool.query(await readFile(new URL("./migrations/temporary-password.sql", import.meta.url), "utf8"));
} finally {
  await pool.end();
}
