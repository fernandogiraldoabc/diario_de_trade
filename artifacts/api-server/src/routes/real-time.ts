import { Router, type IRouter, type Request, type ErrorRequestHandler } from "express";
import { pool, type PoolClient } from "@workspace/db";
import {
  GetRtCatalogResponse, CreateRtCategoryBody, CreateRtCategoryResponse, UpdateRtCategoryBody,
  CreateRtEventBody, CreateRtEventResponse, UpdateRtEventBody,
  ListRtEntriesQueryParams, ListRtEntriesResponse, CreateRtEntryBody, CreateRtEntryResponse,
  UpdateRtEntryBody, UpdateRtEntryResponse, DeleteRtEntryBody,
} from "@workspace/api-zod";
import { RtError, rtDate, rtValue, rtEventInput } from "../lib/real-time";
import { isSystemTestAccount } from "../lib/system-test-account";

const router: IRouter = Router();
const staff = (req: Request) => ["admin", "tutor"].includes(req.user!.role);
function requireStaff(req: Request) {
  if (!staff(req)) throw new RtError(403, "Somente tutor ou administrador pode gerenciar eventos.");
}
function personal(req: Request) {
  if (req.user!.role !== "student") throw new RtError(403, "Somente o aluno pode alterar suas respostas.");
  return req.user!.id;
}
function idParam(req: Request) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw new RtError(400, "Identificador inválido.");
  return id;
}
function uuidParam(req: Request) {
  const id = String(req.params.id);
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id)) throw new RtError(400, "Identificador inválido.");
  return id;
}
async function transaction<T>(work: (client: PoolClient) => Promise<T>) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
const eventSelect = `SELECT e.id,e.name,e.kind,e.reminder,e.unit,e.minimum,e.maximum,e.options,e.active,e.position,e.version,
  e.category_id AS "categoryId", c.name AS "categoryName",c.active AS "categoryActive"
  FROM rt_events e JOIN rt_categories c ON c.id=e.category_id`;
const entrySelect = `SELECT id,student_id AS "studentId",date::text,event_id AS "eventId",snapshot,value,revision,
  to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt",
  to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "updatedAt" FROM rt_entries`;

router.use("/real-time", (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Entre para acessar Tempo real." }); return; }
  if (!["admin", "tutor", "student"].includes(req.user.role)) { res.sendStatus(403); return; }
  if (!["GET", "HEAD"].includes(req.method)) {
    try {
      const origin = req.get("origin");
      if (req.get("sec-fetch-site") === "cross-site" || (origin && new URL(origin).host !== req.get("host"))) throw new Error("Origin");
      if (["POST", "PUT"].includes(req.method) && !req.is("application/json")) throw new Error("Content type");
    } catch { res.status(403).json({ error: "Requisição de outra origem não permitida." }); return; }
  }
  next();
});

router.get("/real-time/catalog", async (req, res): Promise<void> => {
  const [categories, events] = await Promise.all([
    pool.query("SELECT id,name,active,position FROM rt_categories WHERE ($1 OR active) ORDER BY position,lower(name),id", [staff(req)]),
    pool.query(`${eventSelect} WHERE ($1 OR (e.active AND c.active)) ORDER BY c.position,e.position,lower(e.name),e.id`, [staff(req)]),
  ]);
  res.json(GetRtCatalogResponse.parse({ categories: categories.rows, events: events.rows }));
});
router.post("/real-time/categories", async (req, res): Promise<void> => {
  requireStaff(req);
  const b = CreateRtCategoryBody.safeParse(req.body);
  if (!b.success || !b.data.name.trim() || !Number.isSafeInteger(b.data.position)) throw new RtError(400, "Informe nome, situação e ordem válidos.");
  const { rows: [row] } = await pool.query("INSERT INTO rt_categories(name,active,position) VALUES($1,$2,$3) RETURNING *", [b.data.name.trim(), b.data.active, b.data.position]);
  res.status(201).json(CreateRtCategoryResponse.parse(row));
});
router.put("/real-time/categories/:id", async (req, res): Promise<void> => {
  requireStaff(req);
  const id = idParam(req), b = UpdateRtCategoryBody.safeParse(req.body);
  if (!b.success || !b.data.name.trim() || !Number.isSafeInteger(b.data.position)) throw new RtError(400, "Informe nome, situação e ordem válidos.");
  const result = await transaction(async c => {
    const { rows: [row] } = await c.query("UPDATE rt_categories SET name=$2,active=$3,position=$4 WHERE id=$1 RETURNING *", [id, b.data.name.trim(), b.data.active, b.data.position]);
    if (!row) throw new RtError(404, "Classificação não encontrada.");
    // Invalidate drafts of events whose visible category metadata changed.
    await c.query("UPDATE rt_events SET version=version+1 WHERE category_id=$1", [id]);
    return row;
  });
  res.json(CreateRtCategoryResponse.parse(result));
});
router.delete("/real-time/categories/:id", async (req, res): Promise<void> => {
  requireStaff(req);
  const id = idParam(req);
  await transaction(async c => {
    const { rowCount } = await c.query("SELECT id FROM rt_categories WHERE id=$1 FOR UPDATE", [id]);
    if (!rowCount) throw new RtError(404, "Classificação não encontrada.");
    const used = await c.query("SELECT id FROM rt_events WHERE category_id=$1 LIMIT 1", [id]);
    if (used.rowCount) {
      await c.query("UPDATE rt_categories SET active=false WHERE id=$1", [id]);
      await c.query("UPDATE rt_events SET version=version+1 WHERE category_id=$1", [id]);
    } else await c.query("DELETE FROM rt_categories WHERE id=$1", [id]);
  });
  res.sendStatus(204);
});
async function saveEvent(req: Request, id?: number) {
  requireStaff(req);
  const parsed = (id ? UpdateRtEventBody : CreateRtEventBody).safeParse(req.body);
  if (!parsed.success) throw new RtError(400, "Confira os campos do evento.");
  const b = rtEventInput(parsed.data);
  return transaction(async c => {
    const cat = await c.query("SELECT id FROM rt_categories WHERE id=$1 FOR UPDATE", [b.categoryId]);
    if (!cat.rowCount) throw new RtError(400, "Classificação não disponível.");
    const values = [b.name, b.categoryId, b.kind, b.reminder, b.unit, b.minimum, b.maximum, JSON.stringify(b.options), b.active, b.position];
    let eventId = id;
    if (id) {
      if (!b.version) throw new RtError(400, "Atualize o cadastro antes de editar.");
      const updated = await c.query(`UPDATE rt_events SET name=$1,category_id=$2,kind=$3,reminder=$4,unit=$5,minimum=$6,maximum=$7,options=$8,active=$9,position=$10,version=version+1
        WHERE id=$11 AND version=$12 RETURNING id`, [...values, id, b.version]);
      if (!updated.rowCount) throw new RtError(409, "Este evento foi alterado. Atualize a lista antes de editar.");
    } else {
      const { rows: [row] } = await c.query("INSERT INTO rt_events(name,category_id,kind,reminder,unit,minimum,maximum,options,active,position) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id", values);
      eventId = row.id;
    }
    return (await c.query(`${eventSelect} WHERE e.id=$1`, [eventId])).rows[0];
  });
}
router.post("/real-time/events", async (req, res): Promise<void> => {
  res.status(201).json(CreateRtEventResponse.parse(await saveEvent(req)));
});
router.put("/real-time/events/:id", async (req, res): Promise<void> => {
  res.json(CreateRtEventResponse.parse(await saveEvent(req, idParam(req))));
});
router.delete("/real-time/events/:id", async (req, res): Promise<void> => {
  requireStaff(req);
  const id = idParam(req);
  await transaction(async c => {
    // Serialize against category edits and new entries, always category then event.
    const { rows: [event] } = await c.query("SELECT category_id FROM rt_events WHERE id=$1", [id]);
    if (!event) throw new RtError(404, "Evento não encontrado.");
    await c.query("SELECT id FROM rt_categories WHERE id=$1 FOR UPDATE", [event.category_id]);
    await c.query("SELECT id FROM rt_events WHERE id=$1 FOR UPDATE", [id]);
    const used = await c.query("SELECT id FROM rt_entries WHERE event_id=$1 LIMIT 1", [id]);
    if (used.rowCount) await c.query("UPDATE rt_events SET active=false,version=version+1 WHERE id=$1", [id]);
    else await c.query("DELETE FROM rt_events WHERE id=$1", [id]);
  });
  res.sendStatus(204);
});
router.get("/real-time/entries", async (req, res): Promise<void> => {
  const q = ListRtEntriesQueryParams.safeParse(req.query);
  if (!q.success) throw new RtError(400, "Selecione aluno e data válidos.");
  const date = rtDate(q.data.date);
  let student = req.user!.id;
  if (staff(req)) {
    if (!q.data.studentId) throw new RtError(400, "Selecione um aluno.");
    const { rows: [target] } = await pool.query("SELECT id,email FROM users u WHERE id=$1 AND role='student' AND ($2 OR EXISTS(SELECT 1 FROM enrollments e WHERE e.student_id=u.id))", [q.data.studentId, req.user!.role === "admin"]);
    if (!target || isSystemTestAccount(target)) throw new RtError(404, "Aluno não disponível.");
    student = target.id;
  } else if (q.data.studentId && q.data.studentId !== student) throw new RtError(403, "Você só pode consultar seus registros.");
  const { rows } = await pool.query(`${entrySelect} WHERE student_id=$1 AND date=$2 ORDER BY created_at,id`, [student, date]);
  res.json(ListRtEntriesResponse.parse(rows));
});
router.post("/real-time/entries", async (req, res): Promise<void> => {
  const student = personal(req), b = CreateRtEntryBody.safeParse(req.body);
  if (!b.success || !Number.isSafeInteger(b.data.eventId) || b.data.eventId > 2147483647 ||
      !Number.isSafeInteger(b.data.eventVersion) ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(b.data.id)) {
    throw new RtError(400, "Selecione evento, data e resposta válidos.");
  }
  const date = rtDate(b.data.date);
  const result = await transaction(async c => {
    // A retried request returns its original result even after catalog changes.
    const { rows: [prior] } = await c.query(`${entrySelect} WHERE id=$1`, [b.data.id]);
    if (prior) {
      if (prior.studentId !== student || prior.date !== date || prior.eventId !== b.data.eventId || rtValue(prior.snapshot, b.data.value) !== prior.value) throw new RtError(409, "Este identificador já foi usado. Inicie um novo registro.");
      return prior;
    }
    const { rows: [location] } = await c.query("SELECT category_id FROM rt_events WHERE id=$1", [b.data.eventId]);
    if (!location) throw new RtError(404, "Evento não disponível.");
    await c.query("SELECT id FROM rt_categories WHERE id=$1 FOR SHARE", [location.category_id]);
    const { rows: [event] } = await c.query(`${eventSelect} WHERE e.id=$1 FOR SHARE OF e`, [b.data.eventId]);
    if (!event || !event.active || !event.categoryActive) throw new RtError(409, "Evento desativado. Selecione outro evento.");
    if (event.version !== b.data.eventVersion) throw new RtError(409, "O cadastro do evento mudou. Selecione o evento novamente e confira o lembrete.");
    const value = rtValue(event, b.data.value);
    await c.query("INSERT INTO rt_entries(id,student_id,date,event_id,snapshot,value) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO NOTHING", [b.data.id, student, date, event.id, JSON.stringify(event), value]);
    const { rows: [row] } = await c.query(`${entrySelect} WHERE id=$1`, [b.data.id]);
    if (row.studentId !== student || row.date !== date || row.eventId !== event.id || row.value !== value) throw new RtError(409, "Registro conflitante. Inicie um novo registro.");
    return row;
  });
  res.status(201).json(CreateRtEntryResponse.parse(result));
});
router.put("/real-time/entries/:id", async (req, res): Promise<void> => {
  const student = personal(req), id = uuidParam(req), b = UpdateRtEntryBody.safeParse(req.body);
  if (!b.success || !Number.isSafeInteger(b.data.revision)) throw new RtError(400, "Confira a resposta.");
  const result = await transaction(async c => {
    const { rows: [current] } = await c.query(`${entrySelect} WHERE id=$1 AND student_id=$2 FOR UPDATE`, [id, student]);
    if (!current) throw new RtError(404, "Registro não encontrado.");
    if (current.revision !== b.data.revision) throw new RtError(409, "Este registro foi alterado em outra sessão. Atualize antes de editar.");
    const value = rtValue(current.snapshot, b.data.value);
    await c.query("UPDATE rt_entries SET value=$2,revision=revision+1,updated_at=clock_timestamp() WHERE id=$1", [id, value]);
    return (await c.query(`${entrySelect} WHERE id=$1`, [id])).rows[0];
  });
  res.json(UpdateRtEntryResponse.parse(result));
});
router.delete("/real-time/entries/:id", async (req, res): Promise<void> => {
  const student = personal(req), id = uuidParam(req), b = DeleteRtEntryBody.safeParse(req.body);
  if (!b.success || !Number.isSafeInteger(b.data.revision)) throw new RtError(400, "Atualize antes de excluir.");
  const { rowCount } = await pool.query("DELETE FROM rt_entries WHERE id=$1 AND student_id=$2 AND revision=$3", [id, student, b.data.revision]);
  if (!rowCount) throw new RtError(409, "Registro alterado ou não disponível. Atualize a lista.");
  res.sendStatus(204);
});
const errors: ErrorRequestHandler = (error, req, res, _next) => {
  if (error instanceof RtError) { res.status(error.status).json({ error: error.message }); return; }
  if (error?.code === "23505") { res.status(409).json({ error: "Já existe um item com esse nome nesta classificação." }); return; }
  if (error?.code === "23503") { res.status(409).json({ error: "Este item está em uso. Atualize a lista." }); return; }
  req.log.error({ errorName: error?.name, code: error?.code }, "Real-time operation failed");
  res.status(500).json({ error: "Não foi possível concluir. Seus dados anteriores foram preservados." });
};
router.use("/real-time", errors);
export default router;
