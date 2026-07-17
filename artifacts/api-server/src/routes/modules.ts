import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, modulesTable, materialsTable } from "@workspace/db";
import {
  ListModulesParams,
  CreateModuleParams,
  CreateModuleBody,
  UpdateModuleParams,
  UpdateModuleBody,
  DeleteModuleParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

// GET /courses/:courseId/modules
router.get("/courses/:courseId/modules", async (req, res): Promise<void> => {
  const params = ListModulesParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const modules = await db
    .select()
    .from(modulesTable)
    .where(eq(modulesTable.courseId, params.data.courseId))
    .orderBy(modulesTable.order, modulesTable.createdAt);
  res.json(modules);
});

// POST /courses/:courseId/modules
router.post("/courses/:courseId/modules", async (req, res): Promise<void> => {
  if (!req.isAuthenticated() || req.user.role !== "admin") {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const params = CreateModuleParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = CreateModuleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  // Auto-assign order if not provided
  const existingModules = await db
    .select({ id: modulesTable.id })
    .from(modulesTable)
    .where(eq(modulesTable.courseId, params.data.courseId));
  const order = parsed.data.order ?? existingModules.length;

  // First module of a course is auto-unlocked so students can start immediately
  const isFirstModule = existingModules.length === 0;

  const [module_] = await db
    .insert(modulesTable)
    .values({ ...parsed.data, courseId: params.data.courseId, order, isUnlocked: isFirstModule })
    .returning();
  res.status(201).json(module_);
});

// PATCH /modules/:moduleId
router.patch("/modules/:moduleId", async (req, res): Promise<void> => {
  if (!req.isAuthenticated() || req.user.role !== "admin") {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const params = UpdateModuleParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateModuleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [module_] = await db
    .update(modulesTable)
    .set(parsed.data)
    .where(eq(modulesTable.id, params.data.moduleId))
    .returning();
  if (!module_) {
    res.status(404).json({ error: "Module not found" });
    return;
  }
  res.json(module_);
});

// DELETE /modules/:moduleId
router.delete("/modules/:moduleId", async (req, res): Promise<void> => {
  if (!req.isAuthenticated() || req.user.role !== "admin") {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const params = DeleteModuleParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  await db.delete(modulesTable).where(eq(modulesTable.id, params.data.moduleId));
  res.sendStatus(204);
});

export default router;
