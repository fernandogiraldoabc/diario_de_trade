import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { db, pool, usersTable, sessionsTable, passwordResetTokensTable, passwordResetLimitsTable } from "@workspace/db";
import { createSession, getSession } from "./auth";
import { consumeRecoveryLimit, finishRecovery, hashResetValue, issueRecovery, recoveryConfig, RecoveryError } from "./password-reset";

test("password recovery security on disposable accounts", async (t) => {
  const id = `recovery-test-${crypto.randomUUID()}`;
  const federatedId = `${id}-sso`;
  const email = `${id}@example.invalid`;
  const password = crypto.randomBytes(18).toString("hex");
  const newPassword = crypto.randomBytes(18).toString("hex");
  const originalHash = await bcrypt.hash(password, 12);
  const keys: string[] = [];
  let deliveredToken = "";
  const capture = async (_email: string, link: string) => {
    const url = new URL(link);
    assert.equal(url.pathname, "/redefinir-senha");
    assert.equal(url.search, "");
    deliveredToken = new URLSearchParams(url.hash.slice(1)).get("token")!;
    assert.match(deliveredToken, /^[a-f0-9]{64}$/);
  };
  await db.insert(usersTable).values([
    { id, email, passwordHash: originalHash, role: "student" },
    { id: federatedId, email: `${federatedId}@example.invalid`, role: "student" },
  ]);
  try {
    const oldSession = await createSession({ user: { id, email, role: "student", firstName: null, lastName: null, profileImageUrl: null }, access_token: "" });
    await t.test("request preserves password and active session, stores only a hash", async () => {
      await issueRecovery({ email: email.toUpperCase() }, "https://example.invalid/", capture);
      const [stored] = await db.select().from(passwordResetTokensTable).where(eq(passwordResetTokensTable.userId, id));
      assert.equal(stored.tokenHash, hashResetValue(deliveredToken));
      assert.notEqual(stored.tokenHash, deliveredToken);
      const remaining = stored.expiresAt.getTime() - Date.now();
      assert.ok(remaining > 29 * 60_000 && remaining <= 30 * 60_000);
      const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id));
      assert.equal(user.passwordHash, originalHash);
      assert.ok(await getSession(oldSession));
    });
    await t.test("unknown and federated-only accounts do not generate links", async () => {
      let sends = 0;
      const doNotSend = async () => { sends++; };
      await issueRecovery({ email: `${id}-missing@example.invalid` }, "https://example.invalid/", doNotSend);
      await issueRecovery({ userId: federatedId }, "https://example.invalid/", doNotSend);
      assert.equal(sends, 0);
      assert.equal((await db.select().from(passwordResetTokensTable).where(eq(passwordResetTokensTable.userId, federatedId))).length, 0);
    });
    await t.test("invalid, short, mismatched and over-byte-limit passwords cannot consume token", async () => {
      for (const args of [
        ["invalid", newPassword, newPassword],
        [deliveredToken, "short", "short"],
        [deliveredToken, newPassword, `${newPassword}!`],
        [deliveredToken, "é".repeat(40), "é".repeat(40)],
      ]) {
        await assert.rejects(() => finishRecovery(args[0], args[1], args[2]), RecoveryError);
      }
      assert.ok(await getSession(oldSession));
    });
    await t.test("expired token is rejected", async () => {
      const expired = crypto.randomBytes(32).toString("hex");
      await db.insert(passwordResetTokensTable).values({ tokenHash: hashResetValue(expired), userId: id, expiresAt: new Date(Date.now() - 60_000) });
      await assert.rejects(() => finishRecovery(expired, newPassword, newPassword), RecoveryError);
    });
    await t.test("concurrent attempts allow one winner and revoke all previous sessions and tokens", async () => {
      await createSession({ user: { id, email, role: "student", firstName: null, lastName: null, profileImageUrl: null }, access_token: "" });
      const results = await Promise.allSettled([
        finishRecovery(deliveredToken, newPassword, newPassword),
        finishRecovery(deliveredToken, newPassword, newPassword),
      ]);
      const successes = results.filter((r) => r.status === "fulfilled");
      assert.equal(successes.length, 1);
      const session = await getSession((successes[0] as PromiseFulfilledResult<string>).value);
      assert.equal(session?.user.id, id);
      assert.equal(session?.user.role, "student");
      assert.equal(await getSession(oldSession), null);
      const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id));
      assert.ok(await bcrypt.compare(newPassword, user.passwordHash!));
      assert.equal(await bcrypt.compare(password, user.passwordHash!), false);
      assert.equal((await db.select().from(passwordResetTokensTable).where(eq(passwordResetTokensTable.userId, id))).length, 0);
      await assert.rejects(() => finishRecovery(deliveredToken, newPassword, newPassword), RecoveryError);
    });
    await t.test("delivery failures remove undelivered token and never change the password", async () => {
      await assert.rejects(() => issueRecovery({ userId: id }, "https://example.invalid/", async () => { throw new Error("controlled transport failure"); }));
      assert.equal((await db.select().from(passwordResetTokensTable).where(eq(passwordResetTokensTable.userId, id))).length, 0);
      const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id));
      assert.ok(await bcrypt.compare(newPassword, user.passwordHash!));
    });
    await t.test("persistent rate limits are atomic across concurrent requests", async () => {
      keys.push(hashResetValue(`test:${id}`));
      const allowed = await Promise.all(Array.from({ length: 8 }, () => consumeRecoveryLimit("test", id, 3)));
      assert.equal(allowed.filter(Boolean).length, 3);
    });
    await t.test("missing transport configuration does not enable fake delivery", () => {
      if (!process.env.RESEND_API_KEY || !process.env.PASSWORD_RESET_FROM || !process.env.PASSWORD_RESET_APP_URL) {
        assert.equal(recoveryConfig(), null);
      }
    });
  } finally {
    await db.delete(sessionsTable).where(sql`${sessionsTable.sess}->'user'->>'id' = ${id}`);
    await db.delete(usersTable).where(eq(usersTable.id, id));
    await db.delete(usersTable).where(eq(usersTable.id, federatedId));
    for (const scope of ["account", "user"]) {
      for (const identity of [id, email, federatedId, `${id}-missing@example.invalid`]) keys.push(hashResetValue(`${scope}:${identity}`));
    }
    for (const key of keys) await db.delete(passwordResetLimitsTable).where(eq(passwordResetLimitsTable.key, key));
    await pool.end();
  }
});
