import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import {
  db,
  materialsTable,
  enrollmentsTable,
  formResponsesTable,
  checklistResponsesTable,
} from "@workspace/db";
import {
  ListMaterialsParams,
  CreateMaterialParams,
  CreateMaterialBody,
  GetMaterialParams,
  UpdateMaterialParams,
  UpdateMaterialBody,
  DeleteMaterialParams,
  GetFormResponseParams,
  SubmitFormResponseParams,
  SubmitFormResponseBody,
  GetChecklistResponseParams,
  UpdateChecklistResponseParams,
  UpdateChecklistResponseBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

// GET /modules/:moduleId/materials
router.get("/modules/:moduleId/materials", async (req, res): Promise<void> => {
  const params = ListMaterialsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const materials = await db
    .select()
    .from(materialsTable)
    .where(eq(materialsTable.moduleId, params.data.moduleId))
    .orderBy(materialsTable.order, materialsTable.createdAt);
  res.json(materials);
});

// POST /modules/:moduleId/materials
router.post("/modules/:moduleId/materials", async (req, res): Promise<void> => {
  if (!req.isAuthenticated() || req.user.role !== "admin") {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const params = CreateMaterialParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = CreateMaterialBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const existing = await db
    .select({ id: materialsTable.id })
    .from(materialsTable)
    .where(eq(materialsTable.moduleId, params.data.moduleId));
  const order = parsed.data.order ?? existing.length;

  const [material] = await db
    .insert(materialsTable)
    .values({ ...parsed.data, moduleId: params.data.moduleId, order })
    .returning();
  res.status(201).json(material);
});

// GET /materials/:materialId
router.get("/materials/:materialId", async (req, res): Promise<void> => {
  const params = GetMaterialParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [material] = await db
    .select()
    .from(materialsTable)
    .where(eq(materialsTable.id, params.data.materialId));
  if (!material) {
    res.status(404).json({ error: "Material not found" });
    return;
  }
  res.json(material);
});

// PATCH /materials/:materialId
router.patch("/materials/:materialId", async (req, res): Promise<void> => {
  if (!req.isAuthenticated() || req.user.role !== "admin") {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const params = UpdateMaterialParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateMaterialBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [material] = await db
    .update(materialsTable)
    .set(parsed.data)
    .where(eq(materialsTable.id, params.data.materialId))
    .returning();
  if (!material) {
    res.status(404).json({ error: "Material not found" });
    return;
  }
  res.json(material);
});

// DELETE /materials/:materialId
router.delete("/materials/:materialId", async (req, res): Promise<void> => {
  if (!req.isAuthenticated() || req.user.role !== "admin") {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const params = DeleteMaterialParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  await db.delete(materialsTable).where(eq(materialsTable.id, params.data.materialId));
  res.sendStatus(204);
});

// GET /materials/:materialId/form-response
router.get("/materials/:materialId/form-response", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const params = GetFormResponseParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  // Find user's enrollment for this material's course
  const enrollment = await db
    .select({ id: enrollmentsTable.id })
    .from(enrollmentsTable)
    .where(eq(enrollmentsTable.studentId, req.user.id))
    .limit(1);
  if (enrollment.length === 0) {
    res.status(404).json({ error: "No enrollment found" });
    return;
  }
  const [response] = await db
    .select()
    .from(formResponsesTable)
    .where(
      and(
        eq(formResponsesTable.materialId, params.data.materialId),
        eq(formResponsesTable.enrollmentId, enrollment[0].id),
      ),
    );
  if (!response) {
    res.status(404).json({ error: "No form response found" });
    return;
  }
  res.json(response);
});

// POST /materials/:materialId/form-response
router.post("/materials/:materialId/form-response", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const params = SubmitFormResponseParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = SubmitFormResponseBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const existing = await db
    .select()
    .from(formResponsesTable)
    .where(
      and(
        eq(formResponsesTable.materialId, params.data.materialId),
        eq(formResponsesTable.enrollmentId, parsed.data.enrollmentId),
      ),
    );
  let response;
  if (existing.length > 0) {
    [response] = await db
      .update(formResponsesTable)
      .set({ response: parsed.data.response as Record<string, unknown>, submittedAt: new Date() })
      .where(eq(formResponsesTable.id, existing[0].id))
      .returning();
  } else {
    [response] = await db
      .insert(formResponsesTable)
      .values({
        enrollmentId: parsed.data.enrollmentId,
        materialId: params.data.materialId,
        response: parsed.data.response as Record<string, unknown>,
      })
      .returning();
  }
  res.json(response);
});

// GET /materials/:materialId/checklist-response
router.get("/materials/:materialId/checklist-response", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const params = GetChecklistResponseParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const enrollment = await db
    .select({ id: enrollmentsTable.id })
    .from(enrollmentsTable)
    .where(eq(enrollmentsTable.studentId, req.user.id))
    .limit(1);
  if (enrollment.length === 0) {
    res.status(404).json({ error: "No enrollment found" });
    return;
  }
  const [response] = await db
    .select()
    .from(checklistResponsesTable)
    .where(
      and(
        eq(checklistResponsesTable.materialId, params.data.materialId),
        eq(checklistResponsesTable.enrollmentId, enrollment[0].id),
      ),
    );
  if (!response) {
    res.status(404).json({ error: "No checklist response found" });
    return;
  }
  res.json(response);
});

// POST /materials/:materialId/checklist-response
router.post("/materials/:materialId/checklist-response", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const params = UpdateChecklistResponseParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateChecklistResponseBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const existing = await db
    .select()
    .from(checklistResponsesTable)
    .where(
      and(
        eq(checklistResponsesTable.materialId, params.data.materialId),
        eq(checklistResponsesTable.enrollmentId, parsed.data.enrollmentId),
      ),
    );
  let response;
  if (existing.length > 0) {
    [response] = await db
      .update(checklistResponsesTable)
      .set({ checkedItems: parsed.data.checkedItems, updatedAt: new Date() })
      .where(eq(checklistResponsesTable.id, existing[0].id))
      .returning();
  } else {
    [response] = await db
      .insert(checklistResponsesTable)
      .values({
        enrollmentId: parsed.data.enrollmentId,
        materialId: params.data.materialId,
        checkedItems: parsed.data.checkedItems,
      })
      .returning();
  }
  res.json(response);
});

export default router;
