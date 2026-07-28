import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, journalDaysTable, journalTradesTable, enrollmentsTable } from "@workspace/db";

const router: IRouter = Router();

function requireAuth(req: any, res: any): boolean {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return false;
  }
  return true;
}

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

// ─── helpers ─────────────────────────────────────────────────────────────────

async function getDayWithTrades(dayId: number) {
  const [day] = await db
    .select()
    .from(journalDaysTable)
    .where(eq(journalDaysTable.id, dayId));
  if (!day) return null;
  const trades = await db
    .select()
    .from(journalTradesTable)
    .where(eq(journalTradesTable.journalDayId, dayId))
    .orderBy(journalTradesTable.order, journalTradesTable.createdAt);
  return { ...day, trades };
}

// ─── Student endpoints ────────────────────────────────────────────────────────

// GET /journal
router.get("/journal", async (req, res): Promise<void> => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;
  const days = await db
    .select()
    .from(journalDaysTable)
    .where(eq(journalDaysTable.studentId, userId))
    .orderBy(desc(journalDaysTable.date));
  res.json(days);
});

// GET /journal/:date  — returns day + trades; auto-creates if not found
router.get("/journal/:date", async (req, res): Promise<void> => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;
  const { date } = req.params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: "Invalid date format. Use YYYY-MM-DD" });
    return;
  }

  let [day] = await db
    .select()
    .from(journalDaysTable)
    .where(
      and(
        eq(journalDaysTable.studentId, userId),
        eq(journalDaysTable.date, date),
      ),
    );

  if (!day) {
    [day] = await db
      .insert(journalDaysTable)
      .values({ studentId: userId, date })
      .returning();
  }

  const result = await getDayWithTrades(day.id);
  res.json(result);
});

// PUT /journal/:date  — upsert bestOfDay / worstOfDay / performanceImageUrl / performanceText
router.put("/journal/:date", async (req, res): Promise<void> => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;
  const { date } = req.params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: "Invalid date format. Use YYYY-MM-DD" });
    return;
  }

  const { bestOfDay, worstOfDay, performanceImageUrl, performanceText } = req.body;

  let [day] = await db
    .select()
    .from(journalDaysTable)
    .where(
      and(
        eq(journalDaysTable.studentId, userId),
        eq(journalDaysTable.date, date),
      ),
    );

  if (day) {
    [day] = await db
      .update(journalDaysTable)
      .set({ bestOfDay, worstOfDay, performanceImageUrl, performanceText })
      .where(eq(journalDaysTable.id, day.id))
      .returning();
  } else {
    [day] = await db
      .insert(journalDaysTable)
      .values({ studentId: userId, date, bestOfDay, worstOfDay, performanceImageUrl, performanceText })
      .returning();
  }

  res.json(day);
});

// POST /journal/:date/trades
router.post("/journal/:date/trades", async (req, res): Promise<void> => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;
  const { date } = req.params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: "Invalid date format. Use YYYY-MM-DD" });
    return;
  }

  // Ensure the day exists (auto-create)
  let [day] = await db
    .select()
    .from(journalDaysTable)
    .where(
      and(
        eq(journalDaysTable.studentId, userId),
        eq(journalDaysTable.date, date),
      ),
    );
  if (!day) {
    [day] = await db
      .insert(journalDaysTable)
      .values({ studentId: userId, date })
      .returning();
  }

  const existingTrades = await db
    .select({ id: journalTradesTable.id })
    .from(journalTradesTable)
    .where(eq(journalTradesTable.journalDayId, day.id));

  const { imageUrl, text } = req.body;
  const order = req.body.order ?? existingTrades.length;

  const [trade] = await db
    .insert(journalTradesTable)
    .values({ journalDayId: day.id, imageUrl, text, order })
    .returning();
  res.status(201).json(trade);
});

// PUT /journal/trades/:tradeId
router.put("/journal/trades/:tradeId", async (req, res): Promise<void> => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;
  const tradeId = parseInt(req.params.tradeId);
  if (isNaN(tradeId)) { res.status(400).json({ error: "Invalid tradeId" }); return; }

  // Verify ownership via journalDay
  const [trade] = await db
    .select()
    .from(journalTradesTable)
    .where(eq(journalTradesTable.id, tradeId));
  if (!trade) { res.status(404).json({ error: "Trade not found" }); return; }

  const [day] = await db
    .select()
    .from(journalDaysTable)
    .where(eq(journalDaysTable.id, trade.journalDayId));
  if (!day || day.studentId !== userId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const { imageUrl, text, order } = req.body;
  const [updated] = await db
    .update(journalTradesTable)
    .set({ imageUrl, text, ...(order !== undefined ? { order } : {}) })
    .where(eq(journalTradesTable.id, tradeId))
    .returning();
  res.json(updated);
});

// DELETE /journal/trades/:tradeId
router.delete("/journal/trades/:tradeId", async (req, res): Promise<void> => {
  if (!requireAuth(req, res)) return;
  const userId = req.user!.id;
  const tradeId = parseInt(req.params.tradeId);
  if (isNaN(tradeId)) { res.status(400).json({ error: "Invalid tradeId" }); return; }

  const [trade] = await db
    .select()
    .from(journalTradesTable)
    .where(eq(journalTradesTable.id, tradeId));
  if (!trade) { res.status(404).json({ error: "Trade not found" }); return; }

  const [day] = await db
    .select()
    .from(journalDaysTable)
    .where(eq(journalDaysTable.id, trade.journalDayId));
  if (!day || day.studentId !== userId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  await db.delete(journalTradesTable).where(eq(journalTradesTable.id, tradeId));
  res.sendStatus(204);
});

// ─── Admin-only endpoints ─────────────────────────────────────────────────────

// GET /admin/enrollments/:enrollmentId/journal  (admin + tutor)
router.get("/admin/enrollments/:enrollmentId/journal", async (req, res): Promise<void> => {
  if (!requireTutorOrAdmin(req, res)) return;
  const enrollmentId = parseInt(req.params.enrollmentId);
  if (isNaN(enrollmentId)) { res.status(400).json({ error: "Invalid enrollmentId" }); return; }

  const [enrollment] = await db
    .select({ studentId: enrollmentsTable.studentId })
    .from(enrollmentsTable)
    .where(eq(enrollmentsTable.id, enrollmentId));
  if (!enrollment) { res.status(404).json({ error: "Enrollment not found" }); return; }

  const days = await db
    .select()
    .from(journalDaysTable)
    .where(eq(journalDaysTable.studentId, enrollment.studentId))
    .orderBy(desc(journalDaysTable.date));
  res.json(days);
});

// GET /admin/enrollments/:enrollmentId/journal/:date  (admin + tutor)
router.get("/admin/enrollments/:enrollmentId/journal/:date", async (req, res): Promise<void> => {
  if (!requireTutorOrAdmin(req, res)) return;
  const enrollmentId = parseInt(req.params.enrollmentId);
  if (isNaN(enrollmentId)) { res.status(400).json({ error: "Invalid enrollmentId" }); return; }
  const { date } = req.params;

  const [enrollment] = await db
    .select({ studentId: enrollmentsTable.studentId })
    .from(enrollmentsTable)
    .where(eq(enrollmentsTable.id, enrollmentId));
  if (!enrollment) { res.status(404).json({ error: "Enrollment not found" }); return; }

  const [day] = await db
    .select()
    .from(journalDaysTable)
    .where(
      and(
        eq(journalDaysTable.studentId, enrollment.studentId),
        eq(journalDaysTable.date, date),
      ),
    );
  if (!day) { res.status(404).json({ error: "Day not found" }); return; }

  const result = await getDayWithTrades(day.id);
  res.json(result);
});

export default router;
