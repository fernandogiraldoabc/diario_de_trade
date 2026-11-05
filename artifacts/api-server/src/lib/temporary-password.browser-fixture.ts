/**
 * Private disposable fixtures for browser verification. Not imported by app.
 * Secrets go only into a mode-0600 /tmp file, never stdout.
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import bcrypt from "bcryptjs";
import { inArray, sql } from "drizzle-orm";
import { db, pool, usersTable, sessionsTable, passwordResetAuditTable, passwordResetLimitsTable } from "@workspace/db";
import { hashResetValue } from "./password-reset";

const [action, file] = process.argv.slice(2);
if (!file?.startsWith("/tmp/")) throw new Error("Provide a /tmp fixture path");
try {
  if (action === "seed") {
    const prefix = `temporary-browser-${crypto.randomUUID()}`;
    const password = crypto.randomBytes(18).toString("hex");
    const newPassword = crypto.randomBytes(18).toString("hex");
    const accounts = ["admin", "student", "tutor"].map((role) => ({
      id: `${prefix}-${role}`, email: `${prefix}-${role}@example.invalid`,
      role: role as "admin" | "student" | "tutor", firstName: "Teste", lastName: `Senha ${role}`,
    }));
    const passwordHash = await bcrypt.hash(password, 12);
    await db.insert(usersTable).values(accounts.map((account) => ({ ...account, passwordHash })));
    await fs.writeFile(file, JSON.stringify({ accounts, password, newPassword }), { mode: 0o600, flag: "wx" });
  } else if (action === "cleanup") {
    const fixture = JSON.parse(await fs.readFile(file, "utf8")) as { accounts: { id: string; email: string }[] };
    if (!fixture.accounts.every((a) => a.id.startsWith("temporary-browser-") && a.email.endsWith("@example.invalid"))) {
      throw new Error("Not a disposable fixture");
    }
    const ids = fixture.accounts.map((a) => a.id);
    await db.delete(sessionsTable).where(sql`${sessionsTable.sess}->'user'->>'id' in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})`);
    await db.delete(passwordResetAuditTable).where(inArray(passwordResetAuditTable.targetId, ids));
    const keys = fixture.accounts.flatMap((a) => [
      hashResetValue(`local-login:${a.email}`), hashResetValue(`admin-reset:${a.id}`), hashResetValue(`temporary-change:${a.id}`),
    ]);
    await db.delete(passwordResetLimitsTable).where(inArray(passwordResetLimitsTable.key, keys));
    await db.delete(usersTable).where(inArray(usersTable.id, ids));
    await fs.unlink(file);
  } else throw new Error("Use seed or cleanup");
} finally {
  await pool.end();
}
