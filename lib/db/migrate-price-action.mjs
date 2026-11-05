import pg from "pg";
import { readFile } from "node:fs/promises";

// Reviewed, additive migration only. Never use schema push against shared data.
const pool = new pg.Pool({ connectionString: process.env.SHARED_DATABASE_URL || process.env.DATABASE_URL });
try {
  await pool.query(await readFile(new URL("./migrations/price-action.sql", import.meta.url), "utf8"));
  console.log("PA additive migration applied.");
} finally {
  await pool.end();
}
