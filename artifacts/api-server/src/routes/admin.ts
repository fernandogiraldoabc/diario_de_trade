import { Router, type IRouter } from "express";
import { eq, sql } from "drizzle-orm";
import { db, coursesTable, enrollmentsTable, materialsTable, modulesTable, progressTable, usersTable, formResponsesTable, checklistResponsesTable } from "@workspace/db";

const router: IRouter = Router();

function requireAdmin(req: any, res: any): boolean {
  if (!req.isAuthenticated() || req.user.role !== "admin") {
    res.status(403).json({ error: "Forbidden" });
    return false;
  }
  return true;
}

function requireTutorOrAdmin(req: any, res: any): boolean {
  if (!req.isAuthenticated() || (req.user.role !== "admin" && req.user.role !== "tutor")) {
    res.status(403).json({ error: "Forbidden" });
    return false;
  }
  return true;
}

// GET /admin/stats
router.get("/admin/stats", async (req, res): Promise<void> => {
  if (!requireAdmin(req, res)) return;

  const [totalCourses] = await db.select({ count: sql<number>`count(*)::int` }).from(coursesTable);
  const [publishedCourses] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(coursesTable)
    .where(eq(coursesTable.published, true));
  const [totalStudents] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(usersTable)
    .where(eq(usersTable.role, "student"));
  const [totalEnrollments] = await db.select({ count: sql<number>`count(*)::int` }).from(enrollmentsTable);
  const [totalMaterials] = await db.select({ count: sql<number>`count(*)::int` }).from(materialsTable);

  res.json({
    totalCourses: totalCourses?.count ?? 0,
    publishedCourses: publishedCourses?.count ?? 0,
    totalStudents: totalStudents?.count ?? 0,
    totalEnrollments: totalEnrollments?.count ?? 0,
    totalMaterials: totalMaterials?.count ?? 0,
  });
});

// GET /admin/enrollments  (admin + tutor)
router.get("/admin/enrollments", async (req, res): Promise<void> => {
  if (!requireTutorOrAdmin(req, res)) return;

  const rows = await db
    .select({
      id: enrollmentsTable.id,
      courseId: enrollmentsTable.courseId,
      courseTitle: coursesTable.title,
      studentId: enrollmentsTable.studentId,
      studentName: sql<string>`concat(${usersTable.firstName}, ' ', ${usersTable.lastName})`,
      studentEmail: usersTable.email,
      studentRole: usersTable.role,
      enrolledAt: enrollmentsTable.enrolledAt,
    })
    .from(enrollmentsTable)
    .leftJoin(coursesTable, eq(enrollmentsTable.courseId, coursesTable.id))
    .leftJoin(usersTable, eq(enrollmentsTable.studentId, usersTable.id))
    .orderBy(enrollmentsTable.enrolledAt);

  // For each enrollment, calculate progress
  const result = await Promise.all(
    rows.map(async (row) => {
      const modules = await db
        .select({ id: modulesTable.id })
        .from(modulesTable)
        .where(eq(modulesTable.courseId, row.courseId));

      let totalMaterials = 0;
      if (modules.length > 0) {
        const moduleIds = modules.map((m) => m.id);
        const mats = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(materialsTable)
          .where(sql`${materialsTable.moduleId} = ANY(${sql.raw(`ARRAY[${moduleIds.join(",")}]::int[]`)})`);
        totalMaterials = mats[0]?.count ?? 0;
      }
      const [completed] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(sql`progress`)
        .where(sql`enrollment_id = ${row.id}`);
      const completedCount = completed?.count ?? 0;
      const progressPercent = totalMaterials > 0 ? Math.round((completedCount / totalMaterials) * 100) : 0;

      return { ...row, progressPercent };
    }),
  );

  res.json(result);
});

// GET /admin/enrollments/:enrollmentId/progress
router.get("/admin/enrollments/:enrollmentId/progress", async (req, res): Promise<void> => {
  if (!requireAdmin(req, res)) return;

  const enrollmentId = parseInt(req.params.enrollmentId);
  if (isNaN(enrollmentId)) {
    res.status(400).json({ error: "Invalid enrollmentId" });
    return;
  }

  const [enrollment] = await db
    .select({
      id: enrollmentsTable.id,
      courseId: enrollmentsTable.courseId,
      studentId: enrollmentsTable.studentId,
      enrolledAt: enrollmentsTable.enrolledAt,
      courseTitle: coursesTable.title,
      studentName: sql<string>`concat(${usersTable.firstName}, ' ', ${usersTable.lastName})`,
      studentEmail: usersTable.email,
    })
    .from(enrollmentsTable)
    .leftJoin(coursesTable, eq(enrollmentsTable.courseId, coursesTable.id))
    .leftJoin(usersTable, eq(enrollmentsTable.studentId, usersTable.id))
    .where(eq(enrollmentsTable.id, enrollmentId));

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

  const totalMaterials = modulesWithMaterials.reduce((sum, m) => sum + m.materials.length, 0);
  const progressPercent = totalMaterials > 0 ? Math.round((completedMaterialIds.length / totalMaterials) * 100) : 0;

  const formResponses = await db
    .select()
    .from(formResponsesTable)
    .where(eq(formResponsesTable.enrollmentId, enrollment.id));

  const checklistResponses = await db
    .select()
    .from(checklistResponsesTable)
    .where(eq(checklistResponsesTable.enrollmentId, enrollment.id));

  res.json({
    enrollmentId: enrollment.id,
    courseId: enrollment.courseId,
    courseTitle: enrollment.courseTitle,
    studentName: enrollment.studentName,
    studentEmail: enrollment.studentEmail,
    enrolledAt: enrollment.enrolledAt,
    progressPercent,
    completedMaterialIds,
    modules: modulesWithMaterials,
    formResponses,
    checklistResponses,
  });
});

// PUT /admin/users/:userId/role  — toggle between student and tutor (admin only)
router.put("/admin/users/:userId/role", async (req, res): Promise<void> => {
  if (!requireAdmin(req, res)) return;
  const { userId } = req.params;
  const { role } = req.body;
  if (!["student", "tutor"].includes(role)) {
    res.status(400).json({ error: "Papel inválido. Permitido: student, tutor" });
    return;
  }
  const [user] = await db
    .update(usersTable)
    .set({ role })
    .where(eq(usersTable.id, userId))
    .returning({ id: usersTable.id, role: usersTable.role });
  if (!user) { res.status(404).json({ error: "Usuário não encontrado" }); return; }
  res.json(user);
});

export default router;
