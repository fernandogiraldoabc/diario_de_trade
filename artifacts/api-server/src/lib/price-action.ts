import { pool, type PoolClient } from "@workspace/db";
import { PaError, preparePaFile } from "./price-action-storage";

type Client = PoolClient;
export type PaImageData = { title: string; description?: string; tagIds: number[]; uploadId?: string };
export const imageProjection = `i.id, i.title, i.description, i.created_by AS "createdBy",
  i.created_at AS "createdAt", i.updated_at AS "updatedAt",
  '/api/pa/images/' || i.id || '/file?v=' || extract(epoch FROM i.updated_at) AS "fileUrl",
  COALESCE((SELECT json_agg(json_build_object('id',t.id,'name',t.name,'definition',t.definition) ORDER BY lower(t.name),t.id)
    FROM pa_image_tags it JOIN pa_tags t ON t.id=it.tag_id WHERE it.image_id=i.id),'[]'::json) AS tags`;

export function validTitle(title: string) {
  const clean = title.trim();
  if (!clean) throw new PaError(400, "Informe um título.");
  return clean;
}

export async function readPaImage(id: number, client: Pick<Client, "query"> = pool) {
  const { rows: [image] } = await client.query(`SELECT ${imageProjection} FROM pa_images i WHERE i.id=$1`, [id]);
  if (!image) throw new PaError(404, "Imagem não encontrada.");
  return image;
}

async function lockTags(client: Client, ids: number[]) {
  if (!ids.length) throw new PaError(400, "Selecione pelo menos uma tag.");
  const result = await client.query("SELECT id FROM pa_tags WHERE id=ANY($1::int[]) ORDER BY id FOR KEY SHARE", [ids]);
  if (result.rows.length !== ids.length) throw new PaError(400, "Uma das tags não existe mais. Atualize a seleção.");
}

export async function savePaImage(ownerId: string, data: PaImageData, id?: number) {
  const title = validTitle(data.title);
  const ids = [...new Set(data.tagIds)].sort((a, b) => a - b);
  if (ids.some(id => !Number.isSafeInteger(id) || id < 1 || id > 2147483647)) throw new PaError(400, "Selecione tags válidas.");
  if (data.uploadId && !/^[a-f0-9-]{36}$/.test(data.uploadId)) throw new PaError(400, "Upload inválido.");
  if (!ids.length) throw new PaError(400, "Selecione pelo menos uma tag.");
  if (!id && !data.uploadId) throw new PaError(400, "Envie uma imagem.");
  // Validate metadata and tags before spending storage/CPU on the upload.
  const { rows } = await pool.query("SELECT id FROM pa_tags WHERE id=ANY($1::int[])", [ids]);
  if (rows.length !== ids.length) throw new PaError(400, "Selecione tags existentes.");
  const objectPath = data.uploadId ? await preparePaFile(data.uploadId, ownerId) : undefined;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await lockTags(client, ids);
    if (data.uploadId) {
      const consumed = await client.query("UPDATE pa_uploads SET consumed_at=now() WHERE id=$1 AND owner_id=$2 AND consumed_at IS NULL AND expires_at>now() RETURNING id", [data.uploadId, ownerId]);
      if (!consumed.rowCount) throw new PaError(400, "Upload inválido ou já utilizado. Envie novamente.");
    }
    let imageId = id;
    if (imageId) {
      const { rows: [old] } = await client.query("SELECT object_path FROM pa_images WHERE id=$1 FOR UPDATE", [imageId]);
      if (!old) throw new PaError(404, "Imagem não encontrada.");
      await client.query("UPDATE pa_images SET title=$2,description=$3,object_path=COALESCE($4,object_path),updated_at=now() WHERE id=$1", [imageId, title, data.description ?? "", objectPath ?? null]);
      if (objectPath) await client.query("INSERT INTO pa_file_cleanup(object_path,delete_after) VALUES ($1,now()) ON CONFLICT DO NOTHING", [old.object_path]);
      await client.query("DELETE FROM pa_image_tags WHERE image_id=$1", [imageId]);
    } else {
      const { rows: [created] } = await client.query("INSERT INTO pa_images(title,description,object_path,created_by) VALUES ($1,$2,$3,$4) RETURNING id", [title, data.description ?? "", objectPath, ownerId]);
      imageId = created.id as number;
    }
    await client.query("INSERT INTO pa_image_tags(image_id,tag_id) SELECT $1,unnest($2::int[])", [imageId, ids]);
    if (objectPath) await client.query("DELETE FROM pa_file_cleanup WHERE object_path=$1", [objectPath]);
    const image = await readPaImage(imageId!, client);
    await client.query("COMMIT");
    return image;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

export async function deletePaImageRecord(id: number) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: [image] } = await client.query("DELETE FROM pa_images WHERE id=$1 RETURNING object_path", [id]);
    if (!image) throw new PaError(404, "Imagem não encontrada.");
    await client.query("INSERT INTO pa_file_cleanup(object_path,delete_after) VALUES ($1,now()) ON CONFLICT DO NOTHING", [image.object_path]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

export async function listPaImageRecords(page: number, pageSize: number, tagIds: number[]) {
  // EXISTS avoids duplicate image rows. Count and list share a repeatable snapshot.
  const client = await pool.connect();
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const where = `NOT EXISTS (SELECT 1 FROM unnest($1::int[]) selected(id)
      WHERE NOT EXISTS (SELECT 1 FROM pa_image_tags it WHERE it.image_id=i.id AND it.tag_id=selected.id))`;
    const { rows: [count] } = await client.query(`SELECT count(*)::int AS total FROM pa_images i WHERE ${where}`, [tagIds]);
    const { rows: items } = await client.query(`SELECT ${imageProjection} FROM pa_images i WHERE ${where}
      ORDER BY i.created_at DESC,i.id DESC LIMIT $2 OFFSET $3`, [tagIds, pageSize, (page - 1) * pageSize]);
    await client.query("COMMIT");
    return { items, total: count.total, page, pageSize };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}
