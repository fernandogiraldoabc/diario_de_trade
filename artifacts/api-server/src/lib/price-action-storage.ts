import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import sharp from "sharp";
import { ObjectStorageService, objectStorageClient } from "./objectStorage";
import { logger } from "./logger";

export class PaError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const paStorage = new ObjectStorageService();
export const MAX_PA_BYTES = 10 * 1024 * 1024;
export const isPaPath = (path: string) => /^\/objects\/pa-(?:staging|files)\/[a-f0-9-]{36}$/.test(path);

export function paFile(path: string) {
  if (!isPaPath(path)) throw new PaError(400, "Arquivo não pertence à biblioteca PA.");
  const full = `${paStorage.getPrivateObjectDir().replace(/\/$/, "")}/${path.slice("/objects/".length)}`;
  const [, bucket, ...parts] = full.split("/");
  return objectStorageClient.bucket(bucket).file(parts.join("/"));
}

export async function queuePaFile(path: string, delayMs = 0) {
  if (!isPaPath(path)) throw new Error("Unsafe PA cleanup path");
  await pool.query(
    "INSERT INTO pa_file_cleanup(object_path, delete_after) VALUES ($1,$2) ON CONFLICT DO NOTHING",
    [path, new Date(Date.now() + delayMs)],
  );
}

export async function reservePaUpload(ownerId: string, contentType: string, size: number) {
  const uploadURL = await paStorage.getObjectEntityUploadURL("pa-staging");
  const objectPath = paStorage.normalizeObjectEntityPath(uploadURL);
  const id = randomUUID();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("INSERT INTO pa_uploads(id,object_path,owner_id,content_type,size,expires_at) VALUES ($1,$2,$3,$4,$5,now()+interval '15 minutes')", [id, objectPath, ownerId, contentType, size]);
    // Delay beyond URL expiry: deleting earlier would allow late PUT to recreate an orphan.
    await client.query("INSERT INTO pa_file_cleanup(object_path,delete_after) VALUES ($1,now()+interval '1 hour')", [objectPath]);
    await client.query("COMMIT");
    return { uploadId: id, uploadURL };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

export async function sanitizePaImage(bytes: Buffer, expectedType: string) {
  if (!bytes.length || bytes.length > MAX_PA_BYTES) throw new PaError(400, "A imagem deve ter até 10 MB.");
  try {
    const decoder = sharp(bytes, { limitInputPixels: 40_000_000, failOn: "warning", animated: false });
    const metadata = await decoder.metadata();
    const types: Record<string, string> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
    if (!metadata.format || types[metadata.format] !== expectedType || (metadata.pages ?? 1) > 1) {
      throw new Error("Unsupported image");
    }
    // Decode + re-encode removes active payloads, metadata and appended content.
    return await decoder.rotate().webp({ quality: 90 }).toBuffer();
  } catch {
    throw new PaError(400, "Arquivo inválido. Envie uma imagem JPEG, PNG ou WebP válida, não animada, com até 40 megapixels.");
  }
}

export async function preparePaFile(uploadId: string, ownerId: string) {
  const { rows: [upload] } = await pool.query("SELECT * FROM pa_uploads WHERE id=$1 AND owner_id=$2 AND consumed_at IS NULL AND expires_at>now()", [uploadId, ownerId]);
  if (!upload) throw new PaError(400, "Upload inválido ou expirado. Envie a imagem novamente.");
  const file = paFile(upload.object_path);
  let bytes: Buffer;
  try {
    const [meta] = await file.getMetadata();
    if (Number(meta.size) !== upload.size || Number(meta.size) > MAX_PA_BYTES || meta.contentType !== upload.content_type) {
      throw new PaError(400, "O tamanho ou formato enviado não corresponde ao arquivo. Envie novamente.");
    }
    // Limit actual streamed bytes too, including object replacement races.
    const chunks: Buffer[] = [];
    let length = 0;
    const stream = file.createReadStream();
    for await (const chunk of stream) {
      const part = Buffer.from(chunk);
      length += part.length;
      if (length > MAX_PA_BYTES) {
        stream.destroy();
        throw new PaError(400, "A imagem deve ter até 10 MB.");
      }
      chunks.push(part);
    }
    bytes = Buffer.concat(chunks);
    if (bytes.length !== upload.size) throw new PaError(400, "O arquivo foi alterado. Envie novamente.");
  } catch (error) {
    if (error instanceof PaError) throw error;
    throw new PaError(400, "Não foi possível ler o upload. Aguarde o envio terminar ou envie novamente.");
  }
  const safeBytes = await sanitizePaImage(bytes, upload.content_type);
  const path = `/objects/pa-files/${randomUUID()}`;
  // Durable compensation if save or DB transaction fails, including process crashes.
  await queuePaFile(path, 60 * 60_000);
  await paFile(path).save(safeBytes, { resumable: false, contentType: "image/webp", preconditionOpts: { ifGenerationMatch: 0 } });
  return path;
}

let cleaning = false;
export async function cleanupPaFiles() {
  if (cleaning) return;
  cleaning = true;
  try {
    const { rows } = await pool.query("SELECT object_path FROM pa_file_cleanup WHERE delete_after < now() ORDER BY delete_after LIMIT 50");
    for (const { object_path: path } of rows) {
      try {
        if (!isPaPath(path)) { logger.error("Refusing unsafe PA cleanup path"); continue; }
        const { rowCount } = await pool.query("SELECT 1 FROM pa_images WHERE object_path=$1", [path]);
        if (rowCount) continue;
        await paFile(path).delete({ ignoreNotFound: true });
        await pool.query("DELETE FROM pa_file_cleanup WHERE object_path=$1", [path]);
        await pool.query("DELETE FROM pa_uploads WHERE object_path=$1 AND expires_at<now()", [path]);
      } catch { logger.warn("PA file cleanup failed; retained for retry"); }
    }
  } finally { cleaning = false; }
}

export function startPaCleanup() {
  const run = () => cleanupPaFiles().catch(() => logger.warn("PA cleanup unavailable; will retry"));
  void run();
  const timer = setInterval(run, 5 * 60_000);
  timer.unref();
}
