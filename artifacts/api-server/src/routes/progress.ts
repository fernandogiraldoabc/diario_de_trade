import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db, progressTable, enrollmentsTable } from "@workspace/db";
import { MarkMaterialCompleteBody, UnmarkMaterialCompleteParams } from "@workspace/api-zod";

const router: IRouter = Router();

// POST /progress
router.post("/progress", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const parsed = MarkMaterialCompleteBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  // Check enrollment belongs to user
  const [enrollment] = await db
    .select()
    .from(enrollmentsTable)
    .where(and(eq(enrollmentsTable.id, parsed.data.enrollmentId), eq(enrollmentsTable.studentId, req.user.id)));
  if (!enrollment) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  // Upsert progress
  const existing = await db
    .select()
    .from(progressTable)
    .where(and(eq(progressTable.enrollmentId, parsed.data.enrollmentId), eq(progressTable.materialId, parsed.data.materialId)));
  if (existing.length > 0) {
    res.json(existing[0]);
    return;
  }
  const [progress] = await db
    .insert(progressTable)
    .values({ enrollmentId: parsed.data.enrollmentId, materialId: parsed.data.materialId })
    .returning();
  res.status(201).json(progress);
});

// DELETE /progress/:materialId
router.delete("/progress/:materialId", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const params = UnmarkMaterialCompleteParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  // Find enrollments for this user and delete progress
  const userEnrollments = await db
    .select({ id: enrollmentsTable.id })
    .from(enrollmentsTable)
    .where(eq(enrollmentsTable.studentId, req.user.id));
  if (userEnrollments.length === 0) {
    res.sendStatus(204);
    return;
  }
  const enrollmentIds = userEnrollments.map((e) => e.id);
  for (const enrollmentId of enrollmentIds) {
    await db
      .delete(progressTable)
      .where(and(eq(progressTable.enrollmentId, enrollmentId), eq(progressTable.materialId, params.data.materialId)));
  }
  res.sendStatus(204);
});

export default router;
