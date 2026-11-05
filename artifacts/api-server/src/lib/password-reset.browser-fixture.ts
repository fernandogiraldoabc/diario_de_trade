/**
 * Disposable browser-test data only. Not imported by the application.
 * Writes test credentials to a private /tmp file, never to stdout.
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { db, pool, usersTable, sessionsTable, passwordResetLimitsTable } from "@workspace/db";
import { hashResetValue, issueRecovery } from "./password-reset";

const [action, file] = process.argv.slice(2);
if (!file?.startsWith("/tmp/")) throw new Error("Provide a temporary fixture path");
try {
  if (action === "seed") {
    const id = `recovery-browser-${crypto.randomUUID()}`;
    const email = `${id}@example.invalid`;
    const oldPassword = crypto.randomBytes(18).toString("hex");
    const newPassword = crypto.randomBytes(18).toString("hex");
    await db.insert(usersTable).values({ id, email, firstName: "Teste", lastName: "Recuperação", passwordHash: await bcrypt.hash(oldPassword, 12), role: "student" });
    let fragment = "";
    await issueRecovery({ userId: id }, "https://example.invalid/", async (_email, link) => { fragment = new URL(link).hash; });
    await fs.writeFile(file, JSON.stringify({ id, email, oldPassword, newPassword, fragment }), { mode: 0o600 });
  } else if (action === "cleanup") {
    const { id, email } = JSON.parse(await fs.readFile(file, "utf8")) as { id: string; email: string };
    if (!id.startsWith("recovery-browser-") || !email.endsWith("@example.invalid")) throw new Error("Not a disposable fixture");
    await db.delete(sessionsTable).where(sql`${sessionsTable.sess}->'user'->>'id' = ${id}`);
    await db.delete(usersTable).where(eq(usersTable.id, id));
    for (const [scope, identity] of [["account", id], ["account", email], ["user", id]]) {
      await db.delete(passwordResetLimitsTable).where(eq(passwordResetLimitsTable.key, hashResetValue(`${scope}:${identity}`)));
    }
    await fs.unlink(file);
  } else {
    throw new Error("Use seed or cleanup");
  }
} finally {
  await pool.end();
}
