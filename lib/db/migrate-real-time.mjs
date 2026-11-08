import pg from "pg";
import { readFile } from "node:fs/promises";

// Shared external database: reviewed additive migration, no global schema diff.
const pool = new pg.Pool({ connectionString: process.env.SHARED_DATABASE_URL || process.env.DATABASE_URL });
try {
  await pool.query(await readFile(new URL("./migrations/real-time.sql", import.meta.url), "utf8"));
} finally {
  await pool.end();
}
