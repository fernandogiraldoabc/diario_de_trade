/**
 * Synthetic accounts/assets for browser verification only; never app-imported.
 * Only records belonging to the saved fixture can be removed by cleanup.
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import bcrypt from "bcryptjs";
import sharp from "sharp";
import { pool } from "@workspace/db";
import { deletePaImageRecord } from "./price-action";
import { cleanupPaFiles, paFile } from "./price-action-storage";

const [action, file] = process.argv.slice(2);
if (!file?.startsWith("/tmp/pa-browser-")) throw new Error("Use /tmp/pa-browser-*.json");
type Account = { id: string; role: string; email: string; password: string };
type Fixture = { prefix: string; accounts: Account[]; pngPath: string };
try {
  if (action === "seed") {
    const prefix = `pa-browser-${randomUUID()}`;
    const fixture: Fixture = { prefix, accounts: [], pngPath: "/tmp/pa-browser-pattern.png" };
    for (const role of ["admin", "tutor", "student"]) {
      const account = { id: `${prefix}-${role}`, role, email: `${prefix}-${role}@example.invalid`, password: randomUUID() };
      await pool.query("INSERT INTO users(id,email,first_name,last_name,role,password_hash) VALUES ($1,$2,$3,$4,$5,$6)", [account.id, account.email, "Teste PA", role, role, await bcrypt.hash(account.password, 10)]);
      fixture.accounts.push(account);
    }
    // A small real raster fixture, not a catalog seed.
    await sharp({ create: { width: 900, height: 540, channels: 3, background: "#e5ecdf" } }).png().toFile(fixture.pngPath);
    await fs.writeFile(file, JSON.stringify(fixture), { mode: 0o600 });
  } else if (action === "cleanup") {
    const fixture = JSON.parse(await fs.readFile(file, "utf8")) as Fixture;
    if (!/^pa-browser-[a-f0-9-]{36}$/.test(fixture.prefix) || fixture.accounts.some(a => !a.id.startsWith(fixture.prefix) || !a.email.endsWith("@example.invalid"))) throw new Error("Not a synthetic fixture");
    const ids = fixture.accounts.map(a => a.id);
    const { rows: images } = await pool.query("SELECT id FROM pa_images WHERE created_by=ANY($1::varchar[])", [ids]);
    for (const image of images) await deletePaImageRecord(image.id);
    await cleanupPaFiles();
    await pool.query("DELETE FROM pa_tags WHERE created_by=ANY($1::varchar[])", [ids]);
    const { rows: uploads } = await pool.query("SELECT object_path FROM pa_uploads WHERE owner_id=ANY($1::varchar[])", [ids]);
    // Already expired? Remove now. Otherwise retain delayed durable cleanup:
    // signed URLs can remain valid for 15m, so never delete their queue early.
    for (const row of uploads) await paFile(row.object_path).delete({ ignoreNotFound: true });
    await pool.query("DELETE FROM pa_uploads WHERE owner_id=ANY($1::varchar[])", [ids]);
    await pool.query("DELETE FROM sessions WHERE sess->'user'->>'id'=ANY($1::text[])", [ids]);
    await pool.query("DELETE FROM users WHERE id=ANY($1::varchar[])", [ids]);
    await fs.unlink(file);
    await fs.unlink(fixture.pngPath).catch(() => {});
  } else throw new Error("Use seed or cleanup");
} finally { await pool.end(); }
