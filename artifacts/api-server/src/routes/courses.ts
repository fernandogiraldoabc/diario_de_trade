import { Router, type IRouter } from "express";
import { eq, sql, and } from "drizzle-orm";
import { db, coursesTable, modulesTable, materialsTable, enrollmentsTable, progressTable } from "@workspace/db";
import {
  CreateCourseBody,
  UpdateCourseBody,
  GetCourseParams,
  UpdateCourseParams,
  DeleteCourseParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

// Helper: count enrollments per course
async function getCourseWithCounts(courseId: number) {
  const [enrollment] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(enrollmentsTable)
    .where(eq(enrollmentsTable.courseId, courseId));

  const moduleRows = await db
    .select({ id: modulesTable.id })
    .from(modulesTable)
    .where(eq(modulesTable.courseId, courseId));

  let materialCount = 0;
  if (moduleRows.length > 0) {
    const moduleIds = moduleRows.map((m) => m.id);
    const [matCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(materialsTable)
      .where(sql`${materialsTable.moduleId} = ANY(${sql.raw(`ARRAY[${moduleIds.join(",")}]`)})`);
    materialCount = matCount?.count ?? 0;
  }

  return {
    enrollmentCount: enrollment?.count ?? 0,
    moduleCount: moduleRows.length,
    materialCount,
  };
}

// GET /courses
router.get("/courses", async (req, res): Promise<void> => {
  const isAdmin = req.isAuthenticated() && req.user.role === "admin";
  const courses = await db.select().from(coursesTable).orderBy(coursesTable.createdAt);

  const filtered = isAdmin ? courses : courses.filter((c) => c.published);
  const result = await Promise.all(
    filtered.map(async (c) => {
      const counts = await getCourseWithCounts(c.id);
      return { ...c, ...counts };
    }),
  );
  res.json(result);
});

// POST /courses
router.post("/courses", async (req, res): Promise<void> => {
  if (!req.isAuthenticated() || req.user.role !== "admin") {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const parsed = CreateCourseBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [course] = await db.insert(coursesTable).values(parsed.data).returning();
  const counts = await getCourseWithCounts(course.id);
  res.status(201).json({ ...course, ...counts });
});

// GET /courses/:courseId
router.get("/courses/:courseId", async (req, res): Promise<void> => {
  const params = GetCourseParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [course] = await db.select().from(coursesTable).where(eq(coursesTable.id, params.data.courseId));
  if (!course) {
    res.status(404).json({ error: "Course not found" });
    return;
  }
  const isAdmin = req.isAuthenticated() && req.user.role === "admin";
  if (!course.published && !isAdmin) {
    res.status(404).json({ error: "Course not found" });
    return;
  }
  const modules = await db
    .select()
    .from(modulesTable)
    .where(eq(modulesTable.courseId, course.id))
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

  res.json({ ...course, modules: modulesWithMaterials });
});

// PATCH /courses/:courseId
router.patch("/courses/:courseId", async (req, res): Promise<void> => {
  if (!req.isAuthenticated() || req.user.role !== "admin") {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const params = UpdateCourseParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateCourseBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [course] = await db
    .update(coursesTable)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(coursesTable.id, params.data.courseId))
    .returning();
  if (!course) {
    res.status(404).json({ error: "Course not found" });
    return;
  }
  const counts = await getCourseWithCounts(course.id);
  res.json({ ...course, ...counts });
});

// DELETE /courses/:courseId
router.delete("/courses/:courseId", async (req, res): Promise<void> => {
  if (!req.isAuthenticated() || req.user.role !== "admin") {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const params = DeleteCourseParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  await db.delete(coursesTable).where(eq(coursesTable.id, params.data.courseId));
  res.sendStatus(204);
});

export default router;
