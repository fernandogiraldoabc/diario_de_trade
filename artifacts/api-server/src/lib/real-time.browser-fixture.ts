// Disposable browser-verification data only; never imported by the app.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFile, writeFile, unlink } from "node:fs/promises";
import bcrypt from "bcryptjs";
import { pool } from "@workspace/db";

const [action, file] = process.argv.slice(2);
if (!file?.startsWith("/tmp/")) throw new Error("Use a private /tmp manifest");
try {
  if (action === "seed") {
    const prefix = `rt-browser-${randomUUID()}`;
    const accounts = [];
    for (const role of ["admin", "student"] as const) {
      const id = `${prefix}-${role}`, email = `${id}@example.invalid`, password = randomBytes(24).toString("base64url");
      await pool.query("INSERT INTO users(id,email,first_name,role,password_hash) VALUES($1,$2,'Teste Tempo real',$3,$4)", [id, email, role, await bcrypt.hash(password, 10)]);
      accounts.push({ id, email, password, role });
    }
    const { rows: [category] } = await pool.query("INSERT INTO rt_categories(name,position) VALUES($1,9999) RETURNING id", [prefix]);
    for (const kind of ["integer", "boolean", "decimal", "text", "choice"]) {
      await pool.query(`INSERT INTO rt_events(category_id,name,kind,reminder,unit,options,position)
        VALUES($1,$2,$3,$4,$5,$6,9999)`, [category.id, `${prefix} ${kind}`, kind, "Lembrete sintético: observar o contexto", ["integer", "decimal"].includes(kind) ? "pontos" : "", JSON.stringify(kind === "choice" ? ["Alta", "Baixa"] : [])]);
    }
    await writeFile(file, JSON.stringify({ prefix, accounts, categoryId: category.id }), { mode: 0o600 });
  } else if (action === "cleanup") {
    const fixture = JSON.parse(await readFile(file, "utf8"));
    if (!/^rt-browser-[a-f0-9-]{36}$/.test(fixture.prefix) || !fixture.accounts.every((a: { id: string; email: string }) => a.id.startsWith(fixture.prefix) && a.email.endsWith("@example.invalid"))) throw new Error("Not synthetic fixture data");
    const ids = fixture.accounts.map((a: { id: string }) => a.id);
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await c.query("DELETE FROM rt_entries WHERE student_id=ANY($1::varchar[])", [ids]);
      // Never remove observations by another account, even if it happened to use
      // a temporary fixture event during verification.
      await c.query("DELETE FROM rt_events e WHERE (e.name LIKE $1 OR e.category_id IN (SELECT id FROM rt_categories WHERE name LIKE $1)) AND NOT EXISTS(SELECT 1 FROM rt_entries r WHERE r.event_id=e.id)", [`${fixture.prefix}%`]);
      await c.query("DELETE FROM rt_categories c WHERE c.name LIKE $1 AND NOT EXISTS(SELECT 1 FROM rt_events e WHERE e.category_id=c.id)", [`${fixture.prefix}%`]);
      await c.query("DELETE FROM sessions WHERE sess->'user'->>'id'=ANY($1::text[])", [ids]);
      const loginKeys = fixture.accounts.map((a: { email: string }) => createHash("sha256").update(`local-login:${a.email}`).digest("hex"));
      await c.query("DELETE FROM password_reset_limits WHERE key=ANY($1::text[])", [loginKeys]);
      await c.query("DELETE FROM users WHERE id=ANY($1::varchar[])", [ids]);
      await c.query("COMMIT");
    } catch (e) { await c.query("ROLLBACK"); throw e; }
    finally { c.release(); }
    await unlink(file);
  } else throw new Error("Use seed or cleanup");
} finally { await pool.end(); }
