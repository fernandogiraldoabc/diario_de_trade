import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import request from "supertest";
import sharp from "sharp";
import { pool } from "@workspace/db";
import app from "../app";
import { createSession } from "./auth";
import { paFile, sanitizePaImage, cleanupPaFiles } from "./price-action-storage";

test("PA: isolated schema, permissions, CRUD, filtering and storage security", async t => {
  const schema = `pa_test_${randomUUID().replaceAll("-", "")}`;
  const root = await pool.connect();
  await root.query(`CREATE SCHEMA "${schema}"`);
  await root.query(`SET search_path TO "${schema}", public`);
  // Every pooled connection uses this isolated schema; no real records touched.
  pool.on("connect", client => { void client.query(`SET search_path TO "${schema}", public`); });
  root.release();
  const paths = new Set<string>();
  const cookies: Record<string, string> = {};
  const token = randomUUID();
  let tagA = 0, tagB = 0, imageA = 0, imageB = 0;
  const api = (role: string) => ({
    get: (path: string) => request(app).get(path).set("Cookie", cookies[role] ?? ""),
    post: (path: string, data: object) => request(app).post(path).set("Cookie", cookies[role] ?? "").send(data),
    patch: (path: string, data: object) => request(app).patch(path).set("Cookie", cookies[role] ?? "").send(data),
    delete: (path: string) => request(app).delete(path).set("Cookie", cookies[role] ?? ""),
  });
  const admin = api("admin"), tutor = api("tutor"), student = api("student");
  const png = await sharp({ create: { width: 64, height: 48, channels: 3, background: "#147255" } }).png().toBuffer();
  async function upload(role: string, bytes = png, contentType = "image/png", declaredSize = bytes.length) {
    const result = await api(role).post("/api/pa/uploads", { size: declaredSize, contentType }).expect(201);
    const put = await fetch(result.body.uploadURL, { method: "PUT", headers: { "Content-Type": contentType }, body: bytes });
    assert.ok(put.ok, "direct storage upload succeeds");
    const { rows: [row] } = await pool.query("SELECT object_path FROM pa_uploads WHERE id=$1", [result.body.uploadId]);
    paths.add(row.object_path);
    return result.body.uploadId as string;
  }
  async function rememberFiles() {
    const { rows } = await pool.query("SELECT object_path FROM pa_images UNION SELECT object_path FROM pa_file_cleanup UNION SELECT object_path FROM pa_uploads");
    rows.forEach(row => paths.add(row.object_path));
  }
  try {
    await pool.query("CREATE TABLE users (LIKE public.users INCLUDING ALL); CREATE TABLE sessions (LIKE public.sessions INCLUDING ALL)");
    await pool.query(await readFile("lib/db/migrations/price-action.sql", "utf8"));
    for (const role of ["admin", "tutor", "student"] as const) {
      const id = `${role}-${token}`;
      await pool.query("INSERT INTO users(id,role) VALUES ($1,$2)", [id, role]);
      const sid = await createSession({ user: { id, email: null, firstName: "Teste PA", lastName: null, profileImageUrl: null, role }, access_token: "" });
      cookies[role] = `sid=${sid}`;
    }
    await t.test("anonymous access denied; student management denied for all endpoints", async () => {
      for (const path of ["/api/pa/tags", "/api/pa/images", "/api/pa/images/1/file"]) await request(app).get(path).expect(401);
      for (const [method, path] of [
        ["post", "/api/pa/tags"], ["patch", "/api/pa/tags/1"], ["delete", "/api/pa/tags/1"],
        ["post", "/api/pa/uploads"], ["post", "/api/pa/images"], ["patch", "/api/pa/images/1"], ["delete", "/api/pa/images/1"],
      ]) await request(app)[method as "post"](path).set("Cookie", cookies.student).send({}).expect(403);
      await student.get("/api/pa/images").expect(200).then(r => assert.equal(r.body.total, 0));
    });
    await t.test("tag CRUD, trim/case uniqueness, validation and shared authorship", async () => {
      tagA = (await admin.post("/api/pa/tags", { name: "  Reversão  ", definition: "Mudança de direção" }).expect(201)).body.id;
      tagB = (await tutor.post("/api/pa/tags", { name: "Tendência" }).expect(201)).body.id;
      await tutor.post("/api/pa/tags", { name: "reversão" }).expect(409);
      await tutor.patch(`/api/pa/tags/${tagA}`, { name: "REVERSÃO", definition: "" }).expect(200);
      await admin.patch(`/api/pa/tags/${tagB}`, { name: " reversão " }).expect(409);
      await admin.post("/api/pa/tags", { name: " \t " }).expect(400);
      await student.get("/api/pa/tags").expect(200).then(r => assert.equal(r.body.length, 2));
    });
    await t.test("server decodes allowed formats, rejects active/corrupt/oversized bytes", async () => {
      for (const format of ["jpeg", "png", "webp"] as const) {
        const bytes = await sharp(png)[format]().toBuffer();
        const safe = await sanitizePaImage(bytes, `image/${format}`);
        assert.equal((await sharp(safe).metadata()).format, "webp");
      }
      await assert.rejects(sanitizePaImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), "image/png"));
      await assert.rejects(sanitizePaImage(png, "image/jpeg"));
      await assert.rejects(sanitizePaImage(Buffer.alloc(10485761), "image/png"));
      await admin.post("/api/pa/uploads", { size: 10485761, contentType: "image/png" }).expect(400);
      await tutor.post("/api/pa/uploads", { size: 100, contentType: "image/svg+xml" }).expect(400);
    });
    let usedUpload = "";
    await t.test("upload ownership/purpose/expiry/actual bytes and pending-file secrecy", async () => {
      const pending = await upload("admin");
      const { rows: [row] } = await pool.query("SELECT object_path FROM pa_uploads WHERE id=$1", [pending]);
      await student.get(`/api/storage${row.object_path}`).expect(404);
      await admin.post("/api/pa/images", { title: "Sem tags", tagIds: [], uploadId: pending }).expect(400);
      await tutor.post("/api/pa/images", { title: "Roubo", tagIds: [tagA], uploadId: pending }).expect(400);
      await admin.post("/api/pa/images", { title: "Arbitrário", tagIds: [tagA], uploadId: "/objects/uploads/other" }).expect(400);
      const invalid = await upload("admin", Buffer.from("<svg>not a PNG</svg>"));
      await admin.post("/api/pa/images", { title: "SVG disfarçado", tagIds: [tagA], uploadId: invalid }).expect(400);
      const mismatch = await upload("admin", png, "image/png", png.length + 1);
      await admin.post("/api/pa/images", { title: "Tamanho falso", tagIds: [tagA], uploadId: mismatch }).expect(400);
      await pool.query("UPDATE pa_uploads SET expires_at=now()-interval '1 second' WHERE id=$1", [pending]);
      await admin.post("/api/pa/images", { title: "Expirado", tagIds: [tagA], uploadId: pending }).expect(400);
      usedUpload = await upload("admin");
      imageA = (await admin.post("/api/pa/images", { title: "Primeira", description: "Contexto", tagIds: [tagA, tagB, tagA], uploadId: usedUpload }).expect(201)).body.id;
      imageB = (await tutor.post("/api/pa/images", { title: "Segunda", tagIds: [tagA], uploadId: await upload("tutor") }).expect(201)).body.id;
      await admin.post("/api/pa/images", { title: "Reuso", tagIds: [tagA], uploadId: usedUpload }).expect(400);
      await rememberFiles();
    });
    await t.test("AND filtering, count, stable newest pagination, no duplicates", async () => {
      const all = (await student.get("/api/pa/images?pageSize=1").expect(200)).body;
      assert.equal(all.total, 2);
      assert.equal(all.items[0].id, imageB);
      const second = (await student.get("/api/pa/images?pageSize=1&page=2").expect(200)).body;
      assert.equal(second.items[0].id, imageA);
      assert.equal((await student.get(`/api/pa/images?tagIds=${tagA}`).expect(200)).body.total, 2);
      assert.equal((await student.get(`/api/pa/images?tagIds=${tagA},${tagB}`).expect(200)).body.total, 1);
      assert.equal((await student.get(`/api/pa/images?tagIds=2147483647`).expect(200)).body.total, 0);
      await student.get("/api/pa/images?page=1.5").expect(400);
      await student.get("/api/pa/images?tagIds=abc").expect(400);
      await student.get(`/api/pa/images?tagIds=${tagA},${tagA}`).expect(200).then(r => assert.equal(r.body.total, 2));
    });
    await t.test("authenticated read and blocked legacy access; atomic edits across authors", async () => {
      const result = await student.get(`/api/pa/images/${imageA}/file`).expect(200);
      assert.match(result.headers["cache-control"], /no-store/);
      assert.equal(result.headers["content-type"], "image/webp");
      const { rows: [row] } = await pool.query("SELECT object_path FROM pa_images WHERE id=$1", [imageA]);
      await student.get(`/api/storage${row.object_path}`).expect(404);
      await tutor.patch(`/api/pa/images/${imageA}`, { title: "Editada pelo tutor", description: "", tagIds: [tagB] }).expect(200);
      await admin.patch(`/api/pa/images/${imageB}`, { title: "Editada pelo admin", tagIds: [tagA] }).expect(200);
      await tutor.patch(`/api/pa/images/${imageA}`, { title: "Inválida", tagIds: [tagB, 2147483647] }).expect(400);
      const all = (await student.get("/api/pa/images").expect(200)).body;
      assert.equal(all.items.find((i: { id: number }) => i.id === imageA).title, "Editada pelo tutor");
      await admin.delete(`/api/pa/tags/${tagB}`).expect(409);
      await assert.rejects(pool.query("DELETE FROM pa_image_tags WHERE image_id=$1", [imageA]), { code: "23514" });
    });
    await t.test("replacement uses immutable copy; signed source cannot overwrite published image", async () => {
      const { rows: [old] } = await pool.query("SELECT object_path FROM pa_images WHERE id=$1", [imageA]);
      const newUpload = await upload("tutor");
      const updated = await tutor.patch(`/api/pa/images/${imageA}`, { title: "Substituída", tagIds: [tagB], uploadId: newUpload }).expect(200);
      assert.match(updated.body.fileUrl, /\?v=/);
      const { rows: [current] } = await pool.query("SELECT object_path FROM pa_images WHERE id=$1", [imageA]);
      assert.notEqual(current.object_path, old.object_path);
      await rememberFiles();
      await cleanupPaFiles();
      assert.equal((await paFile(old.object_path).exists())[0], false);
    });
    await t.test("deletion revokes old address, cleanup safe, used tags protected", async () => {
      await tutor.delete(`/api/pa/images/${imageA}`).expect(204);
      await student.get(`/api/pa/images/${imageA}/file`).expect(404);
      await admin.delete(`/api/pa/tags/${tagB}`).expect(204);
      await tutor.delete(`/api/pa/tags/${tagA}`).expect(409);
      await admin.delete(`/api/pa/images/${imageB}`).expect(204);
      await tutor.delete(`/api/pa/tags/${tagA}`).expect(204);
      await cleanupPaFiles();
      assert.equal((await student.get("/api/pa/images").expect(200)).body.total, 0);
    });
  } finally {
    await rememberFiles().catch(() => {});
    for (const path of paths) await paFile(path).delete({ ignoreNotFound: true }).catch(() => {});
    // Schema name generated internally and restricted to safe characters.
    await pool.query(`DROP SCHEMA "${schema}" CASCADE`);
    await pool.end();
  }
});
