import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import request from "supertest";
import sharp from "sharp";
import { pool } from "@workspace/db";
import app from "../app";
import { createSession } from "./auth";
import { calendarDate, parsePerformanceText, performanceTextInReadingOrder } from "./comparison-ocr";
import { comparisonFile } from "./comparison-storage";
import { ObjectStorageService } from "./objectStorage";

test("weekly comparison: isolated schema, financial confirmation and private charts", async t => {
  const schema = `comparison_test_${randomUUID().replaceAll("-", "")}`;
  const root = await pool.connect();
  await root.query(`CREATE SCHEMA "${schema}"`);
  await root.query(`SET search_path TO "${schema}", public`);
  pool.on("connect", client => { void client.query(`SET search_path TO "${schema}", public`); });
  root.release();
  const storage = new ObjectStorageService();
  const paths = new Set<string>();
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const base = "/api/weekly-comparison";
  const date = "2026-11-05", week = "2026-11-02";
  const get = (who: string, path: string) => request(app).get(path).set("Cookie", cookies[who] ?? "");
  const put = (who: string, path: string, data: object) => request(app).put(path).set("Cookie", cookies[who] ?? "").send(data);
  const post = (who: string, path: string, data: object = {}) => request(app).post(path).set("Cookie", cookies[who] ?? "").send(data);
  const readWeek = (who: string, target = "") => get(who, `${base}?weekStart=${week}${target ? `&studentId=${target}` : ""}`);
  try {
    await pool.query(`CREATE TABLE users (LIKE public.users INCLUDING ALL);
      CREATE TABLE sessions (LIKE public.sessions INCLUDING ALL);
      CREATE TABLE enrollments (LIKE public.enrollments INCLUDING ALL);
      CREATE TABLE journal_days (LIKE public.journal_days INCLUDING ALL);
      CREATE TABLE password_reset_limits (LIKE public.password_reset_limits INCLUDING ALL);`);
    await pool.query(await readFile("lib/db/migrations/weekly-comparison.sql", "utf8"));
    for (const who of ["admin", "tutor", "a", "b"]) {
      const role = who === "a" || who === "b" ? "student" : who as "admin" | "tutor";
      ids[who] = `comparison-${randomUUID()}`;
      await pool.query("INSERT INTO users(id,role) VALUES($1,$2)", [ids[who], role]);
      cookies[who] = `sid=${await createSession({ user: { id: ids[who], email: null, firstName: "Teste", lastName: null, profileImageUrl: null, role }, access_token: "" })}`;
    }
    await t.test("calendar and financial parser distinguish Total from liquid; refuse multi-day or ambiguous", () => {
      const text = "05/11/2026 - 05/11/2026 Resultado Liq Tot. R$ 197,64 Resultado Total R$ 199,00 Lucro Bruto R$ 199,00";
      assert.equal(parsePerformanceText(text, date).cents, 19900);
      assert.equal(parsePerformanceText(text.replace("Total R$ 199,00", "Total R$ -199,00"), date).cents, -19900);
      assert.equal(parsePerformanceText(text, date).requiresDateConfirmation, false);
      const undated = parsePerformanceText(text.replaceAll("05/11/2026", ""), date);
      assert.equal(undated.cents, 19900);
      assert.equal(undated.requiresDateConfirmation, true);
      for (const x of [text.replace("05/11/2026", "04/11/2026"), text.replace("Resultado Total", "Lucro Bruto"), `${text} Resultado Total R$ 999,00`]) assert.throws(() => parsePerformanceText(x, date));
      for (const x of ["2026-02-30", "2026-11-07", "not-date"]) assert.throws(() => calendarDate(x));
    });
    await t.test("sparse OCR columns are paired by visual position, not block order", () => {
      const word = (text: string, x: number, y = 100) => ({ text, bbox: { x0: x, y0: y, x1: x + 40, y1: y + 24 } });
      const words = [
        word("Resultado", 450), word("Total", 580),
        word("Lucro", 850), word("Bruto", 920), word("R$", 1010), word("200,00", 1050),
        word("Resultado", 20), word("Liq", 150), word("Tot.", 190), word("R$", 270), word("148,04", 310),
        word("R$", 665, 102), word("163,00", 710, 103), word("04/11/2026", 500, 10),
      ];
      assert.equal(parsePerformanceText(performanceTextInReadingOrder(words), "2026-11-04").cents, 16300);
      const negative = words.map(w => ({ ...w, text: w.text === "163,00" ? "-324,00" : w.text }));
      assert.equal(parsePerformanceText(performanceTextInReadingOrder(negative), "2026-11-04").cents, -32400);
      const missing = words.filter(w => !["R$", "163,00"].includes(w.text) || w.bbox.x0 < 600 || w.bbox.x0 > 800);
      assert.throws(() => parsePerformanceText(performanceTextInReadingOrder(missing), "2026-11-04"));
      assert.throws(() => parsePerformanceText("04/11/2026\nResultado Total\nR$ 500,00", "2026-11-04"));
    });
    await t.test("authentication, authorization, valid five-day interval and no data on GET", async () => {
      await get("anon", `${base}?weekStart=${week}`).expect(401);
      await readWeek("a", ids.b).expect(403);
      await get("a", `${base}?weekStart=2026-11-03`).expect(400);
      const r = await readWeek("a").expect(200);
      assert.equal(r.body.days.length, 5);
      assert.equal(r.body.days[4].date, "2026-11-06");
      assert.equal(r.body.days[0].analystSwings, null);
      assert.equal(r.body.days[0].result, null);
      assert.equal(r.body.canEditPersonal, true);
      assert.equal((await pool.query("SELECT count(*) FROM comparison_days")).rows[0].count, "0");
    });
    await t.test("shared reference editable by staff only; missing distinct from zero", async () => {
      const r = { potential: 600, swings: 1, scalps: 2 };
      await put("a", `${base}/days/${date}/reference`, r).expect(403);
      await put("tutor", `${base}/days/${date}/reference`, r).expect(204);
      for (const who of ["a", "b"]) assert.deepEqual((await readWeek(who)).body.days[3].reference, r);
      await put("admin", `${base}/days/${date}/reference`, { potential: null, swings: 0, scalps: null }).expect(204);
      assert.deepEqual((await readWeek("a")).body.days[3].reference, { potential: null, swings: 0, scalps: null });
      await put("tutor", `${base}/days/${date}/reference`, { ...r, swings: 1.5 }).expect(400);
    });
    await t.test("student weekly risk and daily inputs persist independently and reject invalid writes", async () => {
      await put("a", `${base}/weeks/${week}/risk`, { risk: 200 }).expect(204);
      assert.equal((await readWeek("a")).body.risk, 200);
      assert.equal((await readWeek("b")).body.risk, null);
      assert.equal((await get("a", `${base}?weekStart=2026-11-09`)).body.risk, null);
      await put("a", `${base}/weeks/${week}/risk`, { risk: -1 }).expect(400);
      await put("admin", `${base}/weeks/${week}/risk`, { risk: 200 }).expect(403);
      const input = { analystSwings: 1, analystScalps: null, traderSwings: 0, traderScalps: 1, notes: "Observação preservada" };
      await put("a", `${base}/days/${date}`, input).expect(204);
      assert.equal((await readWeek("a")).body.days[3].notes, input.notes);
      assert.equal((await readWeek("b")).body.days[3].notes, "");
      await put("a", `${base}/days/${date}`, { ...input, traderScalps: .5 }).expect(400);
      await put("a", `${base}/days/${date}`, input).set("Origin", "https://evil.invalid").expect(403);
      await put("a", `${base}/days/${date}/result`, { value: -20.35, extractionId: null }).expect(204);
      assert.equal((await readWeek("a")).body.days[3].result, -20.35);
    });
    let reportPath = "";
    await t.test("real sample OCR previews 199 without saving; source change rejects confirmation", async () => {
      const url = await storage.getObjectEntityUploadURL();
      reportPath = storage.normalizeObjectEntityPath(url);
      paths.add(reportPath);
      const bytes = await readFile("attached_assets/image_1794065658788.png");
      assert.ok((await fetch(url, { method: "PUT", body: bytes, headers: { "Content-Type": "image/png" } })).ok);
      await pool.query("INSERT INTO journal_days(student_id,date,performance_image_url) VALUES($1,$2,$3)", [ids.a, date, reportPath]);
      const preview = await post("a", `${base}/days/${date}/extract`).expect(200);
      assert.equal(preview.body.value, 199);
      assert.equal(preview.body.requiresDateConfirmation, false);
      assert.equal((await readWeek("a")).body.days[3].result, -20.35);
      await put("a", `${base}/days/${date}/result`, { value: 199, extractionId: preview.body.extractionId, dateConfirmed: false }).expect(400);
      await put("b", `${base}/days/${date}/result`, { value: 199, extractionId: preview.body.extractionId, dateConfirmed: true }).expect(409);
      await pool.query("UPDATE journal_days SET performance_image_url=null WHERE student_id=$1", [ids.a]);
      await put("a", `${base}/days/${date}/result`, { value: 199, extractionId: preview.body.extractionId, dateConfirmed: true }).expect(409);
      await pool.query("UPDATE journal_days SET performance_image_url=$2 WHERE student_id=$1", [ids.a, reportPath]);
      await put("a", `${base}/days/${date}/result`, { value: 199, extractionId: preview.body.extractionId, dateConfirmed: true }).expect(204);
      await put("a", `${base}/days/${date}/result`, { value: 199, extractionId: preview.body.extractionId, dateConfirmed: true }).expect(409);
      const r = (await readWeek("a")).body.days[3];
      assert.equal(r.result, 199); assert.equal(r.resultSource, "print"); assert.equal(r.reportChanged, false);
      await pool.query("UPDATE journal_days SET performance_image_url=null WHERE student_id=$1", [ids.a]);
      assert.equal((await readWeek("a")).body.days[3].reportChanged, true);
      await get("b", `${base}/students/${ids.a}/days/${date}/report-file`).expect(403);
    });
    await t.test("undated print reads total but requires explicit date confirmation before saving", async () => {
      const original = await readFile("attached_assets/image_1794065658788.png");
      const meta = await sharp(original).metadata();
      const headerMask = await sharp({ create: { width: meta.width!, height: 30, channels: 3, background: "#333333" } }).png().toBuffer();
      const bytes = await sharp(original).composite([{ input: headerMask, top: 0, left: 0 }]).png().toBuffer();
      const url = await storage.getObjectEntityUploadURL();
      const path = storage.normalizeObjectEntityPath(url);
      paths.add(path);
      assert.ok((await fetch(url, { method: "PUT", body: bytes, headers: { "Content-Type": "image/png" } })).ok);
      await pool.query("UPDATE journal_days SET performance_image_url=$2 WHERE student_id=$1", [ids.a, path]);
      const preview = await post("a", `${base}/days/${date}/extract`).expect(200);
      assert.equal(preview.body.value, 199);
      assert.equal(preview.body.requiresDateConfirmation, true);
      assert.equal(preview.body.date, date);
      const input = { value: 198, extractionId: preview.body.extractionId };
      await put("a", `${base}/days/${date}/result`, input).expect(400);
      await put("a", `${base}/days/${date}/result`, { ...input, dateConfirmed: false }).expect(400);
      assert.equal((await readWeek("a")).body.days[3].result, 199);
      await put("a", `${base}/days/${date}/result`, { ...input, dateConfirmed: true }).expect(204);
      assert.equal((await readWeek("a")).body.days[3].result, 198);
    });
    await t.test("chart uploads are owned, immutable after finalize and private; failed replacement preserves old", async () => {
      const png = await sharp({ create: { width: 64, height: 48, channels: 3, background: "#7799aa" } }).png().toBuffer();
      const upload = await post("a", `${base}/uploads`, { size: png.length, contentType: "image/png" }).expect(201);
      const { rows: [u] } = await pool.query("SELECT object_path FROM comparison_uploads WHERE id=$1", [upload.body.uploadId]);
      paths.add(u.object_path);
      assert.ok((await fetch(upload.body.uploadURL, { method: "PUT", body: png, headers: { "Content-Type": "image/png" } })).ok);
      await put("b", `${base}/days/${date}/chart`, { uploadId: upload.body.uploadId }).expect(409);
      await get("a", `/api/storage${u.object_path}`).expect(404);
      await put("a", `${base}/days/${date}/chart`, { uploadId: upload.body.uploadId }).expect(204);
      const { rows: [day] } = await pool.query("SELECT chart_path FROM comparison_days WHERE student_id=$1", [ids.a]);
      paths.add(day.chart_path);
      assert.notEqual(day.chart_path, u.object_path);
      assert.equal((await readWeek("a")).body.days[3].hasChart, true);
      await get("a", `${base}/students/${ids.a}/days/${date}/chart-file`).expect(200);
      await get("b", `${base}/students/${ids.a}/days/${date}/chart-file`).expect(403);
      await get("a", `/api/storage${day.chart_path}`).expect(404);
      await put("a", `${base}/days/${date}/chart`, { uploadId: upload.body.uploadId }).expect(409);
      assert.equal((await pool.query("SELECT chart_path FROM comparison_days WHERE student_id=$1", [ids.a])).rows[0].chart_path, day.chart_path);
    });
  } finally {
    for (const path of paths) {
      const file = path.includes("/comparison-") ? comparisonFile(path) : await storage.getObjectEntityFile(path);
      await file.delete({ ignoreNotFound: true }).catch(() => {});
    }
    await pool.query(`DROP SCHEMA "${schema}" CASCADE`);
    await pool.end();
  }
});
