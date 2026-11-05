import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import request from "supertest";
import { eq, inArray, sql } from "drizzle-orm";
import { db, pool, usersTable, sessionsTable, passwordResetAuditTable, passwordResetLimitsTable, passwordResetTokensTable } from "@workspace/db";
import app from "../app";
import { createSession, getSession } from "./auth";
import { publicAuthUser, resetTemporaryPassword, changeTemporaryPassword } from "./temporary-password";
import { hashResetValue } from "./password-reset";

test("admin-assisted temporary passwords on disposable accounts", async (t) => {
  const prefix = `temporary-test-${crypto.randomUUID()}`;
  const ids = ["admin", "student", "tutor", "sso"].map((s) => `${prefix}-${s}`);
  const oldPassword = crypto.randomBytes(18).toString("hex");
  const newPassword = crypto.randomBytes(18).toString("hex");
  const hash = await bcrypt.hash(oldPassword, 12);
  const rows = await db.insert(usersTable).values(ids.map((id, i) => ({
    id, email: `${id}@example.invalid`, firstName: "Teste descartável",
    role: (i === 0 ? "admin" : i === 2 ? "tutor" : "student") as "admin" | "student" | "tutor",
    passwordHash: i === 3 ? null : hash,
  }))).returning();
  const sid = async (i: number) => createSession({ user: publicAuthUser(rows[i]), access_token: "" });
  const adminSid = await sid(0);
  const studentSid = await sid(1);
  const tutorSid = await sid(2);
  const post = (path: string, sessionId: string) => request(app).post(path)
    .set("Host", "example.invalid").set("Origin", "https://example.invalid")
    .set("X-Password-Reset", "1").set("Content-Type", "application/json").set("Cookie", `sid=${sessionId}`);
  let temporaryPassword = "";
  let restrictedSid = "";
  try {
    await t.test("list includes accounts without enrollment; hides passwords and excludes admins", async () => {
      const response = await request(app).get("/api/admin/password-access/users").set("Cookie", `sid=${adminSid}`);
      assert.equal(response.status, 200);
      for (const id of ids.slice(1)) assert.ok(response.body.some((u: { id: string }) => u.id === id));
      assert.ok(!response.body.some((u: { id: string }) => u.id === ids[0]));
      assert.ok(!JSON.stringify(response.body).includes(hash));
      assert.equal(response.headers["cache-control"], "no-store");
    });
    await t.test("students/tutors/anonymous cannot reset; CSRF cannot reset; SSO/admin excluded", async () => {
      const path = `/api/admin/password-access/users/${ids[1]}/reset`;
      for (const s of [studentSid, tutorSid, "invalid"]) assert.equal((await post(path, s).send({})).status, 403);
      assert.equal((await post(path, adminSid).set("Origin", "https://evil.invalid").send({})).status, 403);
      assert.equal((await post(path, adminSid).unset("X-Password-Reset").send({})).status, 403);
      for (const id of [ids[0], ids[3]]) {
        assert.equal((await post(`/api/admin/password-access/users/${id}/reset`, adminSid).send({})).status, 409);
      }
      assert.ok(await getSession(studentSid));
    });
    await t.test("reset rotates credential, revokes sessions/tokens, stores only bcrypt and audits metadata", async () => {
      await db.insert(passwordResetTokensTable).values({
        tokenHash: hashResetValue(crypto.randomUUID()), userId: ids[1], expiresAt: new Date(Date.now() + 60_000),
      });
      const response = await post(`/api/admin/password-access/users/${ids[1]}/reset`, adminSid).send({});
      assert.equal(response.status, 200);
      assert.equal(response.headers["cache-control"], "no-store");
      temporaryPassword = response.body.temporaryPassword;
      assert.ok(temporaryPassword.length >= 24);
      const [user] = await db.select().from(usersTable).where(eq(usersTable.id, ids[1]));
      assert.ok(user.mustChangePassword);
      assert.ok(await bcrypt.compare(temporaryPassword, user.passwordHash!));
      assert.ok(!await bcrypt.compare(oldPassword, user.passwordHash!));
      assert.equal(await getSession(studentSid), null);
      assert.equal((await db.select().from(passwordResetTokensTable).where(eq(passwordResetTokensTable.userId, ids[1]))).length, 0);
      assert.ok(new Date(response.body.expiresAt).getTime() > Date.now() + 23 * 3600_000);
      const audit = await db.select().from(passwordResetAuditTable).where(eq(passwordResetAuditTable.targetId, ids[1]));
      assert.equal(audit.length, 1);
      assert.ok(!JSON.stringify(audit).includes(temporaryPassword));
    });
    await t.test("temporary login is restricted on every API including public course/storage paths", async () => {
      const login = await request(app).post("/api/auth/login-local").send({ email: rows[1].email, password: temporaryPassword });
      assert.equal(login.status, 200);
      assert.equal(login.body.mustChangePassword, true);
      const cookies = login.headers["set-cookie"] as unknown as string[];
      restrictedSid = cookies[0].match(/sid=([^;]+)/)![1];
      const auth = await request(app).get("/api/auth/user").set("Cookie", `sid=${restrictedSid}`);
      assert.equal(auth.body.user.mustChangePassword, true);
      for (const path of ["/api/admin/stats", "/api/courses", "/api/users/me", "/api/storage/objects/anything"]) {
        const response = await request(app).get(path).set("Cookie", `sid=${restrictedSid}`);
        assert.equal(response.status, 403);
        assert.equal(response.body.code, "PASSWORD_CHANGE_REQUIRED");
      }
    });
    await t.test("invalid/mismatched/over-byte/unchanged passwords preserve restricted session", async () => {
      for (const [password, confirmPassword] of [
        ["short", "short"], [newPassword, "other"], ["é".repeat(40), "é".repeat(40)],
        [temporaryPassword, temporaryPassword],
      ]) {
        assert.equal((await post("/api/auth/change-temporary-password", restrictedSid).send({ password, confirmPassword })).status, 400);
      }
      assert.ok(await getSession(restrictedSid));
    });
    await t.test("concurrent changes have one winner, remove all sessions, and allow normal new login", async () => {
      const results = await Promise.allSettled([
        changeTemporaryPassword(ids[1], restrictedSid, newPassword, newPassword),
        changeTemporaryPassword(ids[1], restrictedSid, newPassword, newPassword),
      ]);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      assert.equal(await getSession(restrictedSid), null);
      const [user] = await db.select().from(usersTable).where(eq(usersTable.id, ids[1]));
      assert.equal(user.mustChangePassword, false);
      assert.equal(user.temporaryPasswordExpiresAt, null);
      const good = await request(app).post("/api/auth/login-local").send({ email: rows[1].email, password: newPassword });
      assert.equal(good.status, 200);
      assert.equal(good.body.mustChangePassword, false);
      for (const password of [oldPassword, temporaryPassword]) {
        assert.equal((await request(app).post("/api/auth/login-local").send({ email: rows[1].email, password })).status, 401);
      }
    });
    await t.test("tutors supported; later reset invalidates earlier temporary credentials/session", async () => {
      const first = await resetTemporaryPassword(ids[0], ids[2]);
      const [user] = await db.select().from(usersTable).where(eq(usersTable.id, ids[2]));
      const firstSid = await createSession({ user: publicAuthUser(user), access_token: "" });
      const second = await resetTemporaryPassword(ids[0], ids[2]);
      assert.notEqual(first.temporaryPassword, second.temporaryPassword);
      await assert.rejects(() => changeTemporaryPassword(ids[2], firstSid, newPassword, newPassword));
      assert.equal((await request(app).post("/api/auth/login-local").send({ email: rows[2].email, password: first.temporaryPassword })).status, 401);
      await db.update(usersTable).set({ temporaryPasswordExpiresAt: new Date(Date.now() - 1000) }).where(eq(usersTable.id, ids[2]));
      assert.equal((await request(app).post("/api/auth/login-local").send({ email: rows[2].email, password: second.temporaryPassword })).status, 401);
    });
    await t.test("failed login attempts are persistently limited", async () => {
      for (let n = 0; n < 10; n++) await request(app).post("/api/auth/login-local").send({ email: rows[3].email, password: "invalid" });
      assert.equal((await request(app).post("/api/auth/login-local").send({ email: rows[3].email, password: "invalid" })).status, 429);
    });
  } finally {
    await db.delete(sessionsTable).where(sql`${sessionsTable.sess}->'user'->>'id' in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})`);
    await db.delete(passwordResetAuditTable).where(inArray(passwordResetAuditTable.targetId, ids));
    const keys = [
      ...rows.map((r) => hashResetValue(`local-login:${r.email}`)),
      hashResetValue(`admin-reset:${ids[0]}`), hashResetValue(`temporary-change:${ids[1]}`),
    ];
    await db.delete(passwordResetLimitsTable).where(inArray(passwordResetLimitsTable.key, keys));
    await db.delete(usersTable).where(inArray(usersTable.id, ids));
    await pool.end();
  }
});
