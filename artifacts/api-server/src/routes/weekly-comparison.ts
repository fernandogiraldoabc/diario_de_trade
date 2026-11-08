import { randomUUID } from "node:crypto";
import { Router, type IRouter, type Request, type ErrorRequestHandler } from "express";
import { pool } from "@workspace/db";
import {
  GetWeeklyComparisonQueryParams, GetWeeklyComparisonResponse, ListComparisonStudentsResponse,
  SaveComparisonRiskBody, SaveComparisonDayBody, SaveComparisonReferenceBody,
  ConfirmComparisonResultBody, RequestComparisonUploadBody, RequestComparisonUploadResponse,
  SaveComparisonChartBody, ExtractComparisonResultResponse,
} from "@workspace/api-zod";
import { calendarDate, ComparisonError, moneyCents, plusDays, recognizePerformance } from "../lib/comparison-ocr";
import { comparisonFile, finalizeComparisonChart, performanceBytes, reserveComparisonUpload } from "../lib/comparison-storage";
import { consumeRecoveryLimit } from "../lib/password-reset";
import { isSystemTestAccount } from "../lib/system-test-account";

const router: IRouter = Router();
const staff = (req: Request) => ["admin", "tutor"].includes(req.user!.role);
const personal = (req: Request) => {
  if (req.user!.role !== "student") throw new ComparisonError(403, "Somente o aluno pode alterar seus dados pessoais.");
  return req.user!.id;
};
const requireStaff = (req: Request) => { if (!staff(req)) throw new ComparisonError(403, "Somente tutor ou administrador pode alterar a referência."); };
const dayParam = (req: Request) => calendarDate(req.params.date);
const centsNumber = (value: string | number | null | undefined) => value == null ? null : Number(value) / 100;
const integerCounts = (...values: (number | null)[]) => {
  if (values.some(v => v !== null && !Number.isInteger(v))) throw new ComparisonError(400, "As quantidades devem ser números inteiros.");
};

router.use("/weekly-comparison", (req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Entre para acessar o comparativo." }); return; }
  if (!["student", "admin", "tutor"].includes(req.user.role)) { res.sendStatus(403); return; }
  if (!["GET", "HEAD"].includes(req.method)) {
    try {
      const origin = req.get("origin");
      const allowedHost = req.get("host");
      if (req.get("sec-fetch-site") === "cross-site" || (origin && new URL(origin).host !== allowedHost)) throw new Error("Origin");
      if (req.method === "PUT" && !req.is("application/json")) throw new Error("Content type");
    } catch { res.status(403).json({ error: "Requisição de outra origem não permitida." }); return; }
  }
  next();
});

async function targetStudent(req: Request, supplied?: unknown) {
  if (supplied === undefined || supplied === req.user!.id) return req.user!.id;
  if (typeof supplied !== "string" || supplied.length > 100 || !staff(req)) throw new ComparisonError(403, "Você não pode acessar os dados deste aluno.");
  const { rows } = await pool.query(
    "SELECT id FROM users u WHERE id=$1 AND role='student' AND ($2::boolean OR EXISTS(SELECT 1 FROM enrollments e WHERE e.student_id=u.id))",
    [supplied, req.user!.role === "admin"]);
  if (!rows.length) throw new ComparisonError(404, "Aluno não disponível.");
  return supplied;
}

async function journalReport(student: string, date: string) {
  const { rows: [row] } = await pool.query("SELECT performance_image_url FROM journal_days WHERE student_id=$1 AND date=$2 ORDER BY updated_at DESC,id DESC LIMIT 1", [student, date]);
  return row?.performance_image_url as string | null | undefined;
}

router.get("/weekly-comparison/students", async (req, res): Promise<void> => {
  requireStaff(req);
  const { rows } = await pool.query("SELECT id,trim(concat_ws(' ',first_name,last_name)) AS name,coalesce(email,'') AS email FROM users u WHERE role='student' AND ($1::boolean OR EXISTS(SELECT 1 FROM enrollments e WHERE e.student_id=u.id)) ORDER BY lower(first_name),id", [req.user!.role === "admin"]);
  res.json(ListComparisonStudentsResponse.parse(rows.filter(user => !isSystemTestAccount(user))));
});

router.get("/weekly-comparison", async (req, res): Promise<void> => {
  const query = GetWeeklyComparisonQueryParams.safeParse(req.query);
  if (!query.success) throw new ComparisonError(400, "Selecione uma semana válida.");
  const start = calendarDate(query.data.weekStart, true);
  const student = await targetStudent(req, query.data.studentId);
  const end = plusDays(start, 4);
  const [{ rows: days }, { rows: references }, { rows: [week] }, { rows: reports }] = await Promise.all([
    pool.query("SELECT *,date::text AS date FROM comparison_days WHERE student_id=$1 AND date BETWEEN $2 AND $3", [student, start, end]),
    pool.query("SELECT *,date::text AS date FROM comparison_references WHERE date BETWEEN $1 AND $2", [start, end]),
    pool.query("SELECT risk_cents FROM comparison_weeks WHERE student_id=$1 AND week_start=$2", [student, start]),
    pool.query("SELECT DISTINCT ON (date) date,performance_image_url FROM journal_days WHERE student_id=$1 AND date BETWEEN $2 AND $3 ORDER BY date,updated_at DESC,id DESC", [student, start, end]),
  ]);
  res.json(GetWeeklyComparisonResponse.parse({
    weekStart: start, weekEnd: end, studentId: student,
    risk: centsNumber(week?.risk_cents), canEditPersonal: student === req.user!.id && req.user!.role === "student", canEditReference: staff(req),
    days: Array.from({ length: 5 }, (_, i) => {
      const date = plusDays(start, i);
      const d = days.find(d => d.date === date);
      const r = references.find(r => r.date === date);
      const report = reports.find(r => r.date === date)?.performance_image_url;
      return {
        date, reference: { potential: centsNumber(r?.potential_cents), swings: r?.swings ?? null, scalps: r?.scalps ?? null },
        analystSwings: d?.analyst_swings ?? null, analystScalps: d?.analyst_scalps ?? null,
        traderSwings: d?.trader_swings ?? null, traderScalps: d?.trader_scalps ?? null,
        notes: d?.notes ?? "", hasChart: !!d?.chart_path,
        result: centsNumber(d?.result_cents), resultSource: d?.result_source ?? null,
        hasPerformanceReport: !!report, reportChanged: d?.result_source === "print" && d.result_source_path !== (report ?? null),
      };
    }),
  }));
});

router.put("/weekly-comparison/weeks/:weekStart/risk", async (req, res): Promise<void> => {
  const student = personal(req), start = calendarDate(req.params.weekStart, true);
  const body = SaveComparisonRiskBody.safeParse(req.body);
  if (!body.success) throw new ComparisonError(400, "Informe um risco positivo ou deixe em branco.");
  await pool.query("INSERT INTO comparison_weeks(student_id,week_start,risk_cents) VALUES($1,$2,$3) ON CONFLICT(student_id,week_start) DO UPDATE SET risk_cents=excluded.risk_cents", [student, start, moneyCents(body.data.risk)]);
  res.sendStatus(204);
});

router.put("/weekly-comparison/days/:date", async (req, res): Promise<void> => {
  const student = personal(req), date = dayParam(req);
  const body = SaveComparisonDayBody.safeParse(req.body);
  if (!body.success) throw new ComparisonError(400, "Informe quantidades de 0 a 10000 e observações com até 10000 caracteres.");
  const b = body.data;
  integerCounts(b.analystSwings, b.analystScalps, b.traderSwings, b.traderScalps);
  await pool.query(`INSERT INTO comparison_days(student_id,date,analyst_swings,analyst_scalps,trader_swings,trader_scalps,notes) VALUES($1,$2,$3,$4,$5,$6,$7)
    ON CONFLICT(student_id,date) DO UPDATE SET analyst_swings=excluded.analyst_swings,analyst_scalps=excluded.analyst_scalps,trader_swings=excluded.trader_swings,trader_scalps=excluded.trader_scalps,notes=excluded.notes,updated_at=now()`,
  [student, date, b.analystSwings, b.analystScalps, b.traderSwings, b.traderScalps, b.notes]);
  res.sendStatus(204);
});

router.put("/weekly-comparison/days/:date/reference", async (req, res): Promise<void> => {
  requireStaff(req);
  const date = dayParam(req), body = SaveComparisonReferenceBody.safeParse(req.body);
  if (!body.success) throw new ComparisonError(400, "Informe potencial positivo ou zero e quantidades inteiras.");
  integerCounts(body.data.swings, body.data.scalps);
  await pool.query(`INSERT INTO comparison_references(date,potential_cents,swings,scalps,updated_by) VALUES($1,$2,$3,$4,$5)
    ON CONFLICT(date) DO UPDATE SET potential_cents=excluded.potential_cents,swings=excluded.swings,scalps=excluded.scalps,updated_by=excluded.updated_by,updated_at=now()`,
  [date, moneyCents(body.data.potential), body.data.swings, body.data.scalps, req.user!.id]);
  res.sendStatus(204);
});

router.post("/weekly-comparison/days/:date/extract", async (req, res): Promise<void> => {
  const student = personal(req), date = dayParam(req);
  if (!await consumeRecoveryLimit("comparison-ocr", student, 10)) throw new ComparisonError(429, "Limite de leituras atingido. Aguarde 15 minutos ou informe o resultado manualmente.");
  const path = await journalReport(student, date);
  if (!path) throw new ComparisonError(404, "Envie e salve o print do relatório em Meu Caminho para este dia.");
  const parsed = await recognizePerformance(await performanceBytes(path), date);
  if (path !== await journalReport(student, date)) throw new ComparisonError(409, "O relatório foi substituído durante a leitura. Leia o novo print.");
  const id = randomUUID();
  await pool.query("INSERT INTO comparison_extractions(id,student_id,date,source_path,value_cents,expires_at) VALUES($1,$2,$3,$4,$5,now()+interval '30 minutes')", [id, student, date, path, parsed.cents]);
  res.json(ExtractComparisonResultResponse.parse({ extractionId: id, value: parsed.cents / 100, date, label: parsed.label, requiresDateConfirmation: parsed.requiresDateConfirmation }));
});

router.put("/weekly-comparison/days/:date/result", async (req, res): Promise<void> => {
  const student = personal(req), date = dayParam(req);
  const body = ConfirmComparisonResultBody.safeParse(req.body);
  if (!body.success || (body.data.extractionId !== null && !/^[a-f0-9-]{36}$/.test(body.data.extractionId))) throw new ComparisonError(400, "Confira o resultado antes de confirmar.");
  if (body.data.extractionId && body.data.dateConfirmed !== true) throw new ComparisonError(400, "Confirme que o relatório pertence exclusivamente ao dia selecionado antes de salvar.");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    let sourcePath: string | null = null;
    if (body.data.extractionId) {
      const { rows: [preview] } = await client.query("SELECT * FROM comparison_extractions WHERE id=$1 AND student_id=$2 AND date=$3 AND expires_at>now() FOR UPDATE", [body.data.extractionId, student, date]);
      if (!preview) throw new ComparisonError(409, "Leitura expirada ou já confirmada. Leia novamente.");
      const { rows: [report] } = await client.query("SELECT performance_image_url FROM journal_days WHERE student_id=$1 AND date=$2 ORDER BY updated_at DESC,id DESC LIMIT 1 FOR UPDATE", [student, date]);
      if (preview.source_path !== report?.performance_image_url) throw new ComparisonError(409, "O print foi substituído. Leia o relatório novamente antes de confirmar.");
      sourcePath = preview.source_path;
      await client.query("DELETE FROM comparison_extractions WHERE id=$1", [preview.id]);
    }
    await client.query(`INSERT INTO comparison_days(student_id,date,result_cents,result_source,result_source_path) VALUES($1,$2,$3,$4,$5)
      ON CONFLICT(student_id,date) DO UPDATE SET result_cents=excluded.result_cents,result_source=excluded.result_source,result_source_path=excluded.result_source_path,updated_at=now()`,
    [student, date, moneyCents(body.data.value), sourcePath ? "print" : "manual", sourcePath]);
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
  res.sendStatus(204);
});

router.post("/weekly-comparison/uploads", async (req, res): Promise<void> => {
  const student = personal(req), body = RequestComparisonUploadBody.safeParse(req.body);
  if (!body.success || !Number.isSafeInteger(body.data.size)) throw new ComparisonError(400, "Envie JPEG, PNG ou WebP de até 10 MB.");
  if (!await consumeRecoveryLimit("comparison-upload", student, 30)) throw new ComparisonError(429, "Muitos envios. Aguarde 15 minutos.");
  res.status(201).json(RequestComparisonUploadResponse.parse(await reserveComparisonUpload(student, body.data.contentType, body.data.size)));
});

router.put("/weekly-comparison/days/:date/chart", async (req, res): Promise<void> => {
  const student = personal(req), date = dayParam(req), body = SaveComparisonChartBody.safeParse(req.body);
  if (!body.success || !/^[a-f0-9-]{36}$/.test(body.data.uploadId)) throw new ComparisonError(400, "Envio inválido.");
  await finalizeComparisonChart(student, date, body.data.uploadId);
  res.sendStatus(204);
});

router.get("/weekly-comparison/students/:studentId/days/:date/chart-file", async (req, res): Promise<void> => {
  const student = await targetStudent(req, req.params.studentId), date = dayParam(req);
  const { rows: [day] } = await pool.query("SELECT chart_path FROM comparison_days WHERE student_id=$1 AND date=$2", [student, date]);
  if (!day?.chart_path) throw new ComparisonError(404, "Nenhum gráfico enviado para este dia.");
  res.type("webp");
  const stream = comparisonFile(day.chart_path).createReadStream();
  stream.on("error", () => { if (!res.headersSent) res.status(404).json({ error: "Gráfico indisponível." }); else res.destroy(); });
  res.on("close", () => stream.destroy());
  stream.pipe(res);
});

router.get("/weekly-comparison/students/:studentId/days/:date/report-file", async (req, res): Promise<void> => {
  const student = await targetStudent(req, req.params.studentId), date = dayParam(req);
  const path = await journalReport(student, date);
  if (!path) throw new ComparisonError(404, "Nenhum relatório enviado.");
  const bytes = await performanceBytes(path);
  // Decode untrusted legacy journal uploads; do not serve active content.
  const sharp = (await import("sharp")).default;
  const safe = await sharp(bytes, { limitInputPixels: 40_000_000 }).rotate().png().toBuffer();
  res.type("png").send(safe);
});

const errors: ErrorRequestHandler = (error, req, res, _next) => {
  if (error instanceof ComparisonError) { res.status(error.status).json({ error: error.message }); return; }
  req.log.error({ errorName: error?.name, code: error?.code }, "Weekly comparison operation failed");
  res.status(500).json({ error: "Não foi possível concluir. Tente novamente; seus dados anteriores foram preservados." });
};
router.use("/weekly-comparison", errors);
export default router;
