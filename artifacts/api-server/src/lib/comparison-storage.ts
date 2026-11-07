import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import sharp from "sharp";
import { ObjectStorageService, objectStorageClient } from "./objectStorage";
import { ComparisonError } from "./comparison-ocr";

const storage = new ObjectStorageService();
export const MAX_COMPARISON_BYTES = 10 * 1024 * 1024;
export const isComparisonPath = (p: string) => /^\/objects\/comparison-(staging|files)\/[a-f0-9-]{36}$/.test(p);

export function comparisonFile(path: string) {
  if (!isComparisonPath(path)) throw new ComparisonError(400, "Arquivo de gráfico inválido.");
  const full = `${storage.getPrivateObjectDir().replace(/\/$/, "")}/${path.slice("/objects/".length)}`;
  const [, bucket, ...parts] = full.split("/");
  return objectStorageClient.bucket(bucket).file(parts.join("/"));
}

export async function reserveComparisonUpload(owner: string, contentType: string, size: number) {
  const uploadURL = await storage.getObjectEntityUploadURL("comparison-staging");
  const path = storage.normalizeObjectEntityPath(uploadURL);
  const id = randomUUID();
  await pool.query("INSERT INTO comparison_uploads(id,owner_id,object_path,content_type,size,expires_at) VALUES($1,$2,$3,$4,$5,now()+interval '15 minutes')", [id, owner, path, contentType, size]);
  void cleanupStaging().catch(() => {});
  return { uploadId: id, uploadURL };
}

async function cleanupStaging() {
  const { rows } = await pool.query("SELECT id,object_path FROM comparison_uploads WHERE expires_at < now()-interval '1 hour' LIMIT 20");
  for (const row of rows) {
    await comparisonFile(row.object_path).delete({ ignoreNotFound: true });
    await pool.query("DELETE FROM comparison_uploads WHERE id=$1", [row.id]);
  }
  await pool.query("DELETE FROM comparison_extractions WHERE expires_at < now()");
}

export async function boundedDownload(file: ReturnType<typeof comparisonFile>) {
  const [meta] = await file.getMetadata();
  const size = Number(meta.size);
  if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_COMPARISON_BYTES) throw new ComparisonError(422, "A imagem precisa ter até 10 MB.");
  // Bounded stream also protects against an overwritten staging object.
  const stream = file.createReadStream();
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of stream) {
    total += chunk.length;
    if (total > MAX_COMPARISON_BYTES) { stream.destroy(); throw new ComparisonError(422, "A imagem precisa ter até 10 MB."); }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function finalizeComparisonChart(owner: string, date: string, uploadId: string) {
  const { rows: [upload] } = await pool.query("SELECT * FROM comparison_uploads WHERE id=$1 AND owner_id=$2 AND expires_at > now() AND NOT consumed", [uploadId, owner]);
  if (!upload) throw new ComparisonError(409, "Envio inválido ou expirado. Envie o arquivo novamente.");
  let safe: Buffer;
  try {
    const bytes = await boundedDownload(comparisonFile(upload.object_path));
    if (bytes.length !== upload.size) throw new Error("Size mismatch");
    const image = sharp(bytes, { limitInputPixels: 40_000_000, failOn: "warning", animated: false });
    const meta = await image.metadata();
    const formats: Record<string, string> = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp" };
    if (!meta.format || formats[meta.format] !== upload.content_type || (meta.pages ?? 1) > 1) throw new Error("Type mismatch");
    safe = await image.rotate().webp({ quality: 95 }).toBuffer();
  } catch {
    throw new ComparisonError(422, "Imagem inválida. Envie JPEG, PNG ou WebP de até 10 MB e 40 megapixels.");
  }
  const path = `/objects/comparison-files/${randomUUID()}`;
  await comparisonFile(path).save(safe, { resumable: false, metadata: { contentType: "image/webp", cacheControl: "private, no-store" } });
  const client = await pool.connect();
  let oldPath: string | undefined;
  try {
    await client.query("BEGIN");
    const taken = await client.query("UPDATE comparison_uploads SET consumed=true WHERE id=$1 AND owner_id=$2 AND NOT consumed AND expires_at>now() RETURNING id", [uploadId, owner]);
    if (!taken.rowCount) throw new ComparisonError(409, "Este envio já foi utilizado ou expirou.");
    await client.query("INSERT INTO comparison_days(student_id,date) VALUES($1,$2) ON CONFLICT DO NOTHING", [owner, date]);
    const { rows: [day] } = await client.query("SELECT chart_path FROM comparison_days WHERE student_id=$1 AND date=$2 FOR UPDATE", [owner, date]);
    oldPath = day.chart_path;
    await client.query("UPDATE comparison_days SET chart_path=$3,updated_at=now() WHERE student_id=$1 AND date=$2", [owner, date, path]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    await comparisonFile(path).delete({ ignoreNotFound: true }).catch(() => {});
    throw error;
  } finally { client.release(); }
  if (oldPath && isComparisonPath(oldPath)) await comparisonFile(oldPath).delete({ ignoreNotFound: true }).catch(() => {});
}

export async function performanceBytes(path: string) {
  // Never fetch a client-supplied URL or arbitrary network address (SSRF).
  if (!/^\/objects\/uploads\/[a-f0-9-]{36}$/.test(path)) throw new ComparisonError(422, "Este relatório não está no armazenamento compatível. Reenvie o print no Meu Caminho.");
  const file = await storage.getObjectEntityFile(path);
  return boundedDownload(file);
}
