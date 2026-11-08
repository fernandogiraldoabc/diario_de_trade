import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import request from "supertest";
import { pool } from "@workspace/db";
import app from "../app";
import { createSession } from "./auth";
import { rtDate, rtNumber, rtValue } from "./real-time";

test("Tempo real: isolated typed observations and historical catalog", async t => {
  const schema = `rt_test_${randomUUID().replaceAll("-", "")}`;
  const root = await pool.connect();
  await root.query(`CREATE SCHEMA "${schema}"`);
  await root.query(`SET search_path TO "${schema}", public`);
  pool.on("connect", c => { void c.query(`SET search_path TO "${schema}", public`); });
  root.release();
  const cookies: Record<string, string> = {}, ids: Record<string, string> = {};
  const base = "/api/real-time", date = "2026-11-05";
  const get = (who: string, path: string) => request(app).get(path).set("Cookie", cookies[who] ?? "");
  const post = (who: string, path: string, data: object) => request(app).post(path).set("Cookie", cookies[who] ?? "").send(data);
  const put = (who: string, path: string, data: object) => request(app).put(path).set("Cookie", cookies[who] ?? "").send(data);
  const del = (who: string, path: string, data: object = {}) => request(app).delete(path).set("Cookie", cookies[who] ?? "").send(data);
  try {
    await pool.query(`CREATE TABLE users (LIKE public.users INCLUDING ALL);
      CREATE TABLE sessions (LIKE public.sessions INCLUDING ALL);
      CREATE TABLE enrollments (LIKE public.enrollments INCLUDING ALL);`);
    await pool.query(await readFile("lib/db/migrations/real-time.sql", "utf8"));
    for (const who of ["admin", "tutor", "a", "b", "fixture"]) {
      const role = ["admin", "tutor"].includes(who) ? who as "admin" | "tutor" : "student";
      ids[who] = `rt-${randomUUID()}`;
      await pool.query("INSERT INTO users(id,role,email,first_name) VALUES($1,$2,$3,$4)", [ids[who], role, who === "fixture" ? `${ids[who]}@example.invalid` : `${ids[who]}@school.test`, who]);
      cookies[who] = `sid=${await createSession({ user: { id: ids[who], email: null, firstName: who, lastName: null, profileImageUrl: null, role }, access_token: "" })}`;
    }
    const catalog = (who = "admin") => get(who, `${base}/catalog`);
    const categories = (await catalog().expect(200)).body.categories;
    const context = categories.find((c: { name: string }) => c.name === "Contexto").id;
    const input = { name: "Gap", categoryId: context, kind: "integer", reminder: "Observe o contexto", unit: "pontos", minimum: -1000, maximum: 1000, options: [], active: true, position: 0 };
    let event: any, entry: any;
    const newEntry = (value: string, eventId = event.id, eventVersion = event.version) => ({ id: randomUUID(), date, eventId, eventVersion, value });
    await t.test("typed calendar and decimal validation preserve false, zero and negative", () => {
      assert.equal(rtDate(date), date);
      for (const bad of ["2026-02-30", "2026-11-5", "no", undefined]) assert.throws(() => rtDate(bad));
      assert.equal(rtNumber("-1.234,56"), -1234.56);
      assert.equal(rtNumber("0"), 0);
      for (const bad of ["", "NaN", "1e3", "1,2,3", "1.2,3"]) assert.throws(() => rtNumber(bad));
      const bool = { kind: "boolean" as const, minimum: null, maximum: null, options: [] };
      assert.equal(rtValue(bool, "false"), "false");
      assert.throws(() => rtValue(bool, ""));
    });
    await t.test("auth, role and cross-origin protections", async () => {
      await catalog("anon").expect(401);
      await post("a", `${base}/events`, input).expect(403);
      await post("admin", `${base}/events`, input).set("Origin", "https://untrusted.test").expect(403);
      await get("a", `${base}/entries?date=${date}&studentId=${ids.b}`).expect(403);
      await get("tutor", `${base}/entries?date=${date}&studentId=${ids.a}`).expect(404);
      await get("admin", `${base}/entries?date=${date}&studentId=${ids.fixture}`).expect(404);
      await get("a", `${base}/entries?date=2026-02-30`).expect(400);
      const r = await get("admin", "/api/weekly-comparison/students").expect(200);
      assert.ok(r.body.some((u: { id: string }) => u.id === ids.a));
      assert.ok(!r.body.some((u: { id: string }) => u.id === ids.fixture));
    });
    await t.test("catalog CRUD, unique names, limits and option validation", async () => {
      event = (await post("tutor", `${base}/events`, input).expect(201)).body;
      await post("admin", `${base}/events`, input).expect(409);
      await post("admin", `${base}/events`, { ...input, name: "Bad bounds", maximum: -2000 }).expect(400);
      await post("admin", `${base}/events`, { ...input, name: "Bad order", position: 1.5 }).expect(400);
      await post("admin", `${base}/categories`, { name: "Bad order", position: 1.5, active: true }).expect(400);
      await post("admin", `${base}/events`, { ...input, name: "Bad choices", kind: "choice", minimum: null, maximum: null, options: ["a", "a"] }).expect(400);
      const unused = (await post("admin", `${base}/categories`, { name: "Sem uso", position: 10, active: true }).expect(201)).body;
      await put("tutor", `${base}/categories/${unused.id}`, { name: "Outro", position: 11, active: false }).expect(200);
      await del("admin", `${base}/categories/${unused.id}`).expect(204);
    });
    await t.test("negative integer, idempotent retries, recurrence and persistence", async () => {
      const payload = newEntry("-470");
      await post("a", `${base}/entries`, { ...payload, eventId: event.id + 0.5 }).expect(400);
      await post("a", `${base}/entries`, { ...payload, id: "-".repeat(36) }).expect(400);
      entry = (await post("a", `${base}/entries`, payload).expect(201)).body;
      const retry = (await post("a", `${base}/entries`, payload).expect(201)).body;
      assert.equal(retry.id, entry.id);
      await post("a", `${base}/entries`, { ...payload, value: "20" }).expect(409);
      await post("a", `${base}/entries`, newEntry("0")).expect(201);
      await post("a", `${base}/entries`, newEntry("1.2")).expect(400);
      await post("a", `${base}/entries`, newEntry("1001")).expect(400);
      await post("admin", `${base}/entries`, newEntry("1")).expect(403);
      assert.equal((await get("a", `${base}/entries?date=${date}`).expect(200)).body.length, 2);
      assert.equal((await get("b", `${base}/entries?date=${date}`).expect(200)).body.length, 0);
      assert.equal((await get("admin", `${base}/entries?date=${date}&studentId=${ids.a}`).expect(200)).body.length, 2);
    });
    await t.test("all answer kinds: no is not empty, Brazilian decimals and text", async () => {
      for (const [kind, value, options] of [["boolean", "false", []], ["decimal", "12,50", []], ["text", "b1 a b4 (900p)", []], ["choice", "Alta", ["Alta", "Baixa"]]] as const) {
        const ev = (await post("admin", `${base}/events`, { ...input, name: kind, kind, options: [...options], minimum: null, maximum: null }).expect(201)).body;
        const saved = (await post("a", `${base}/entries`, newEntry(value, ev.id, ev.version)).expect(201)).body;
        assert.equal(saved.value, kind === "decimal" ? "12.5" : value);
        await post("a", `${base}/entries`, newEntry("", ev.id, ev.version)).expect(400);
        if (kind === "choice") await post("a", `${base}/entries`, newEntry("Outra", ev.id, ev.version)).expect(400);
      }
    });
    await t.test("catalog changes preserve historical attributes and reject stale drafts", async () => {
      const stale = event;
      event = (await put("admin", `${base}/events/${event.id}`, { ...input, kind: "text", minimum: null, maximum: null, name: "Novo gap", reminder: "Outro lembrete", version: event.version }).expect(200)).body;
      await post("a", `${base}/entries`, newEntry("5", stale.id, stale.version)).expect(409);
      await put("admin", `${base}/events/${event.id}`, { ...input, version: stale.version }).expect(409);
      let rows = (await get("a", `${base}/entries?date=${date}`).expect(200)).body;
      assert.equal(rows[0].snapshot.name, "Gap");
      assert.equal(rows[0].snapshot.kind, "integer");
      assert.equal(rows[0].snapshot.reminder, "Observe o contexto");
      entry = (await put("a", `${base}/entries/${entry.id}`, { value: "-30", revision: entry.revision }).expect(200)).body;
      assert.equal(entry.snapshot.name, "Gap");
      await put("a", `${base}/entries/${entry.id}`, { value: "text invalid for historical integer", revision: entry.revision }).expect(400);
      await del("tutor", `${base}/events/${event.id}`).expect(204);
      assert.ok(!(await catalog("a")).body.events.some((e: { id: number }) => e.id === event.id));
      await post("a", `${base}/entries`, newEntry("1")).expect(409);
      rows = (await get("a", `${base}/entries?date=${date}`)).body;
      assert.equal(rows.length, 6);
      assert.equal(rows[0].snapshot.reminder, "Observe o contexto");
    });
    await t.test("edits and deletes enforce owner and revision; used categories deactivate", async () => {
      await put("b", `${base}/entries/${entry.id}`, { value: "50", revision: entry.revision }).expect(404);
      await put("tutor", `${base}/entries/${entry.id}`, { value: "50", revision: entry.revision }).expect(403);
      await put("a", `${base}/entries/${entry.id}`, { value: "50", revision: 1 }).expect(409);
      await del("b", `${base}/entries/${entry.id}`, { revision: entry.revision }).expect(409);
      await del("a", `${base}/entries/${entry.id}`, { revision: 1 }).expect(409);
      await del("a", `${base}/entries/${entry.id}`, { revision: entry.revision }).expect(204);
      await del("admin", `${base}/categories/${context}`).expect(204);
      assert.ok(!(await catalog("a")).body.categories.some((c: { id: number }) => c.id === context));
      assert.ok((await catalog()).body.categories.some((c: { id: number; active: boolean }) => c.id === context && !c.active));
      assert.equal((await get("a", `${base}/entries?date=${date}`)).body.length, 5);
    });
  } finally {
    await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await pool.end();
  }
});
