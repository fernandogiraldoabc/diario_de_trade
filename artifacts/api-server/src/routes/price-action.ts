import { Router, type IRouter, type ErrorRequestHandler } from "express";
import { pool } from "@workspace/db";
import {
  ListPaTagsResponse, CreatePaTagBody, CreatePaTagResponse,
  UpdatePaTagParams, UpdatePaTagBody, UpdatePaTagResponse, DeletePaTagParams,
  RequestPaUploadBody, RequestPaUploadResponse, ListPaImagesQueryParams, ListPaImagesResponse,
  CreatePaImageBody, CreatePaImageResponse, UpdatePaImageParams, UpdatePaImageBody, UpdatePaImageResponse,
  DeletePaImageParams, GetPaImageFileParams,
} from "@workspace/api-zod";
import { deletePaImageRecord, listPaImageRecords, savePaImage } from "../lib/price-action";
import { PaError, paFile, reservePaUpload } from "../lib/price-action-storage";

const router: IRouter = Router();
router.param("id", (_req, _res, next, value) => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) { next(new PaError(400, "Identificador inválido.")); return; }
  next();
});
router.use("/pa", (req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Entre na sua conta para acessar a biblioteca PA." }); return; }
  if (!["admin", "tutor", "student"].includes(req.user.role)) { res.sendStatus(403); return; }
  if (req.method !== "GET" && req.method !== "HEAD" && !["admin", "tutor"].includes(req.user.role)) {
    res.status(403).json({ error: "Somente administradores e tutores podem gerenciar PA." }); return;
  }
  next();
});

router.get("/pa/tags", async (_req, res): Promise<void> => {
  const { rows } = await pool.query("SELECT id,name,definition FROM pa_tags ORDER BY lower(name),id");
  res.json(ListPaTagsResponse.parse(rows));
});
router.post("/pa/tags", async (req, res): Promise<void> => {
  const parsed = CreatePaTagBody.safeParse(req.body);
  if (!parsed.success || !parsed.data.name.trim()) throw new PaError(400, "Informe o nome da tag, com até 100 caracteres.");
  const { rows: [tag] } = await pool.query("INSERT INTO pa_tags(name,definition,created_by) VALUES ($1,$2,$3) RETURNING id,name,definition", [parsed.data.name.trim(), parsed.data.definition ?? "", req.user!.id]);
  res.status(201).json(CreatePaTagResponse.parse(tag));
});
router.patch("/pa/tags/:id", async (req, res): Promise<void> => {
  const params = UpdatePaTagParams.safeParse(req.params);
  const parsed = UpdatePaTagBody.safeParse(req.body);
  if (!params.success || !parsed.success || !parsed.data.name.trim()) throw new PaError(400, "Informe um nome de tag válido, com até 100 caracteres.");
  const { rows: [tag] } = await pool.query("UPDATE pa_tags SET name=$2,definition=$3,updated_at=now() WHERE id=$1 RETURNING id,name,definition", [params.data.id, parsed.data.name.trim(), parsed.data.definition ?? ""]);
  if (!tag) throw new PaError(404, "Tag não encontrada.");
  res.json(UpdatePaTagResponse.parse(tag));
});
router.delete("/pa/tags/:id", async (req, res): Promise<void> => {
  const params = DeletePaTagParams.safeParse(req.params);
  if (!params.success) throw new PaError(400, "Tag inválida.");
  const result = await pool.query("DELETE FROM pa_tags WHERE id=$1", [params.data.id]);
  if (!result.rowCount) throw new PaError(404, "Tag não encontrada.");
  res.sendStatus(204);
});
router.post("/pa/uploads", async (req, res): Promise<void> => {
  const parsed = RequestPaUploadBody.safeParse(req.body);
  if (!parsed.success || !Number.isInteger(parsed.data.size)) throw new PaError(400, "Envie JPEG, PNG ou WebP de até 10 MB.");
  res.status(201).json(RequestPaUploadResponse.parse(await reservePaUpload(req.user!.id, parsed.data.contentType, parsed.data.size)));
});
router.get("/pa/images", async (req, res): Promise<void> => {
  const parsed = ListPaImagesQueryParams.safeParse(req.query);
  if (!parsed.success) throw new PaError(400, "Filtros ou paginação inválidos.");
  const { page = 1, pageSize = 12, tagIds } = parsed.data;
  if (!Number.isSafeInteger(page) || !Number.isSafeInteger(pageSize)) throw new PaError(400, "Paginação inválida.");
  const ids = tagIds ? [...new Set(tagIds.split(",").map(Number))] : [];
  if (ids.length > 50 || ids.some(id => !Number.isSafeInteger(id) || id < 1 || id > 2147483647) || (page - 1) * pageSize > 2147483647) throw new PaError(400, "Filtros ou paginação inválidos.");
  res.json(ListPaImagesResponse.parse(await listPaImageRecords(page, pageSize, ids)));
});
router.post("/pa/images", async (req, res): Promise<void> => {
  const parsed = CreatePaImageBody.safeParse(req.body);
  if (!parsed.success) throw new PaError(400, "Informe título, imagem e pelo menos uma tag válida.");
  res.status(201).json(CreatePaImageResponse.parse(await savePaImage(req.user!.id, parsed.data)));
});
router.patch("/pa/images/:id", async (req, res): Promise<void> => {
  const params = UpdatePaImageParams.safeParse(req.params);
  const parsed = UpdatePaImageBody.safeParse(req.body);
  if (!params.success || !parsed.success) throw new PaError(400, "Informe título e pelo menos uma tag válida.");
  res.json(UpdatePaImageResponse.parse(await savePaImage(req.user!.id, parsed.data, params.data.id)));
});
router.delete("/pa/images/:id", async (req, res): Promise<void> => {
  const params = DeletePaImageParams.safeParse(req.params);
  if (!params.success) throw new PaError(400, "Imagem inválida.");
  await deletePaImageRecord(params.data.id);
  res.sendStatus(204);
});
router.get("/pa/images/:id/file", async (req, res): Promise<void> => {
  const params = GetPaImageFileParams.safeParse(req.params);
  if (!params.success) throw new PaError(400, "Imagem inválida.");
  const { rows: [image] } = await pool.query("SELECT object_path FROM pa_images WHERE id=$1", [params.data.id]);
  if (!image) throw new PaError(404, "Imagem não encontrada.");
  const file = paFile(image.object_path);
  const [exists] = await file.exists();
  if (!exists) throw new PaError(404, "Arquivo não encontrado.");
  res.setHeader("Content-Type", "image/webp");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Disposition", 'inline; filename="price-action.webp"');
  const stream = file.createReadStream();
  stream.on("error", () => { if (!res.headersSent) res.status(502).json({ error: "Falha ao carregar a imagem." }); else res.destroy(); });
  res.on("close", () => stream.destroy());
  stream.pipe(res);
});

const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  if (error instanceof PaError) { res.status(error.status).json({ error: error.message }); return; }
  // Postgres may wrap errors in cause; never expose SQL or signed paths.
  const code = error?.code ?? error?.cause?.code;
  if (code === "23505") { res.status(409).json({ error: "Já existe uma tag com esse nome." }); return; }
  if (code === "23503") { res.status(409).json({ error: "Esta tag está em uso. Remova-a ou substitua-a nas imagens primeiro." }); return; }
  req.log.error({ errorName: error?.name, code }, "PA operation failed");
  res.status(500).json({ error: "Não foi possível concluir a operação. Tente novamente." });
};
router.use("/pa", errorHandler);
export default router;
