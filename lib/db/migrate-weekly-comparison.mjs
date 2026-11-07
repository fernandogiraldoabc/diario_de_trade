import pg from "pg";
import { readFile } from "node:fs/promises";

// Reviewed additive migration only; never diff the shared database.
const pool = new pg.Pool({ connectionString: process.env.SHARED_DATABASE_URL || process.env.DATABASE_URL });
try {
  await pool.query(await readFile(new URL("./migrations/weekly-comparison.sql", import.meta.url), "utf8"));
} finally {
  await pool.end();
}
