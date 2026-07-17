import { Router, type IRouter } from "express";
import { eq, and, sql } from "drizzle-orm";
import {
  db,
  enrollmentsTable,
  coursesTable,
  modulesTable,
  materialsTable,
  progressTable,
} from "@workspace/db";
import {
  EnrollInCourseBody,
  UnenrollParams,
  GetEnrollmentProgressParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

async function buildEnrollmentWithProgress(enrollment: { id: number; studentId: string; courseId: number; enrolledAt: Date }) {
  const [course] = await db.select().from(coursesTable).where(eq(coursesTable.id, enrollment.courseId));

  // Get all materials for this course
  const modules = await db.select({ id: modulesTable.id }).from(modulesTable).where(eq(modulesTable.courseId, enrollment.courseId));
  let totalMaterials = 0;
  if (modules.length > 0) {
    const moduleIds = modules.map((m) => m.id);
    const mats = await db.select({ id: materialsTable.id }).from(materialsTable)
      .where(sql`${materialsTable.moduleId} = ANY(${sql.raw(`ARRAY[${moduleIds.join(",")}]::int[]`)})`)
    totalMaterials = mats.length;
  }

  const completed = await db.select({ count: sql<number>`count(*)::int` })
    .from(progressTable)
    .where(eq(progressTable.enrollmentId, enrollment.id));
  const completedMaterials = completed[0]?.count ?? 0;
  const progressPercent = totalMaterials > 0 ? Math.round((completedMaterials / totalMaterials) * 100) : 0;

  const enrollmentCounts = { enrollmentCount: 0, moduleCount: modules.length, materialCount: totalMaterials };

  return {
    id: enrollment.id,
    courseId: enrollment.courseId,
    course: course ? { ...course, ...enrollmentCounts } : undefined,
    enrolledAt: enrollment.enrolledAt,
    progressPercent,
    completedMaterials,
    totalMaterials,
  };
}

// GET /enrollments
router.get("/enrollments", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const enrollments = await db
    .select()
    .from(enrollmentsTable)
    .where(eq(enrollmentsTable.studentId, req.user.id))
    .orderBy(enrollmentsTable.enrolledAt);

  const result = await Promise.all(enrollments.map(buildEnrollmentWithProgress));
  res.json(result);
});

// POST /enrollments
router.post("/enrollments", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const parsed = EnrollInCourseBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  // Check if already enrolled
  const existing = await db
    .select()
    .from(enrollmentsTable)
    .where(and(eq(enrollmentsTable.studentId, req.user.id), eq(enrollmentsTable.courseId, parsed.data.courseId)));
  if (existing.length > 0) {
    res.status(409).json({ error: "Already enrolled" });
    return;
  }
  const [enrollment] = await db
    .insert(enrollmentsTable)
    .values({ studentId: req.user.id, courseId: parsed.data.courseId })
    .returning();
  const result = await buildEnrollmentWithProgress(enrollment);
  res.status(201).json(result);
});

// DELETE /enrollments/:enrollmentId
router.delete("/enrollments/:enrollmentId", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const params = UnenrollParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  await db
    .delete(enrollmentsTable)
    .where(and(eq(enrollmentsTable.id, params.data.enrollmentId), eq(enrollmentsTable.studentId, req.user.id)));
  res.sendStatus(204);
});

// GET /enrollments/:enrollmentId/progress
router.get("/enrollments/:enrollmentId/progress", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const params = GetEnrollmentProgressParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [enrollment] = await db
    .select()
    .from(enrollmentsTable)
    .where(eq(enrollmentsTable.id, params.data.enrollmentId));
  if (!enrollment) {
    res.status(404).json({ error: "Enrollment not found" });
    return;
  }

  const completedRows = await db
    .select({ materialId: progressTable.materialId })
    .from(progressTable)
    .where(eq(progressTable.enrollmentId, enrollment.id));
  const completedMaterialIds = completedRows.map((r) => r.materialId);

  const modules = await db
    .select()
    .from(modulesTable)
    .where(eq(modulesTable.courseId, enrollment.courseId))
    .orderBy(modulesTable.order, modulesTable.createdAt);

  const modulesWithMaterials = await Promise.all(
    modules.map(async (m) => {
      const materials = await db
        .select()
        .from(materialsTable)
        .where(eq(materialsTable.moduleId, m.id))
        .orderBy(materialsTable.order, materialsTable.createdAt);
      return { ...m, materials };
    }),
  );

  // Compute isAccessible per module:
  // A module is accessible if: isUnlocked=true AND (it's the first module OR all materials
  // in the previous module have been completed by this student).
  const modulesWithAccess = modulesWithMaterials.map((m, idx) => {
    if (!m.isUnlocked) return { ...m, isAccessible: false };
    if (idx === 0) return { ...m, isAccessible: true };
    const prevModule = modulesWithMaterials[idx - 1];
    const prevAllCompleted = prevModule.materials.every((mat) =>
      completedMaterialIds.includes(mat.id)
    );
    return { ...m, isAccessible: prevAllCompleted };
  });

  const totalMaterials = modulesWithAccess.reduce((sum, m) => sum + m.materials.length, 0);
  const progressPercent = totalMaterials > 0 ? Math.round((completedMaterialIds.length / totalMaterials) * 100) : 0;

  res.json({
    enrollmentId: enrollment.id,
    courseId: enrollment.courseId,
    progressPercent,
    completedMaterialIds,
    modules: modulesWithAccess,
  });
});

export default router;
