import { Router, type IRouter } from "express";
import { and, asc, desc, eq, gte, lte } from "drizzle-orm";
import {
  analystOperatorDaysTable,
  analystOperatorTradesTable,
  db,
  enrollmentsTable,
} from "@workspace/db";
import {
  CreateAnalystOperatorTradeBody,
  CreateAnalystOperatorTradeParams,
  CreateAnalystOperatorTradeResponse,
  DeleteAnalystOperatorTradeParams,
  GetAdminEnrollmentAnalystOperatorDayParams,
  GetAdminEnrollmentAnalystOperatorDayResponse,
  GetAdminEnrollmentAnalystOperatorDaysParams,
  GetAdminEnrollmentAnalystOperatorDaysResponse,
  GetAnalystOperatorChartQueryParams,
  GetAnalystOperatorChartResponse,
  GetAnalystOperatorDayParams,
  GetAnalystOperatorDayResponse,
  ListAnalystOperatorDaysResponse,
  UpdateAnalystOperatorTradeBody,
  UpdateAnalystOperatorTradeParams,
  UpdateAnalystOperatorTradeResponse,
  UpsertAnalystOperatorDayBody,
  UpsertAnalystOperatorDayParams,
  UpsertAnalystOperatorDayResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ANALYST_OPERATOR_TAGS = new Set([
  "ZP - Zerada Precoce",
  "PP - Parcial precoce",
  "HE - Hesitou na entrada",
  "AN - Analista não identificou",
  "ON - Operador não identificou ao vivo",
]);

type Classification = "above" | "aligned" | "below" | "pending";

function requireStudent(req: any, res: any): boolean {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return false;
  }
  if (req.user.role !== "student") {
    res.status(403).json({ error: "This area is available to students only" });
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

function isValidDate(date: string): boolean {
  return DATE_PATTERN.test(date);
}

function compareR(analystR: number | null, operatorR: number | null): Classification {
  if (analystR === null || operatorR === null) return "pending";
  const analystTenths = Math.round(analystR * 10);
  const operatorTenths = Math.round(operatorR * 10);
  if (operatorTenths > analystTenths) return "above";
  if (operatorTenths < analystTenths) return "below";
  return "aligned";
}

function serializeTrade(trade: typeof analystOperatorTradesTable.$inferSelect) {
  return {
    ...trade,
    classification: compareR(trade.analystR, trade.operatorR),
  };
}

function isTradeComplete(trade: typeof analystOperatorTradesTable.$inferSelect): boolean {
  return (
    trade.analystR !== null
    && trade.operatorR !== null
    && Boolean(trade.notes?.trim())
  );
}

function summarizeDay(
  day: typeof analystOperatorDaysTable.$inferSelect,
  trades: Array<typeof analystOperatorTradesTable.$inferSelect>,
) {
  const hasCompleteTrades =
    trades.length > 0 &&
    trades.every((trade) => trade.analystR !== null && trade.operatorR !== null);

  const analystTotalR = hasCompleteTrades
    ? Math.round(trades.reduce((total, trade) => total + (trade.analystR ?? 0), 0) * 10) / 10
    : null;
  const operatorTotalR = hasCompleteTrades
    ? Math.round(trades.reduce((total, trade) => total + (trade.operatorR ?? 0), 0) * 10) / 10
    : null;

  return {
    ...day,
    analystTotalR,
    operatorTotalR,
    classification: compareR(analystTotalR, operatorTotalR),
  };
}

async function getDayWithTrades(dayId: number) {
  const [day] = await db
    .select()
    .from(analystOperatorDaysTable)
    .where(eq(analystOperatorDaysTable.id, dayId));
  if (!day) return null;

  const trades = await db
    .select()
    .from(analystOperatorTradesTable)
    .where(eq(analystOperatorTradesTable.analystOperatorDayId, dayId))
    .orderBy(analystOperatorTradesTable.order, analystOperatorTradesTable.createdAt);

  return {
    ...summarizeDay(day, trades),
    trades: trades.map(serializeTrade),
  };
}

async function getOrCreateDay(studentId: string, date: string) {
  let [day] = await db
    .select()
    .from(analystOperatorDaysTable)
    .where(and(eq(analystOperatorDaysTable.studentId, studentId), eq(analystOperatorDaysTable.date, date)));

  if (!day) {
    const inserted = await db
      .insert(analystOperatorDaysTable)
      .values({ studentId, date })
      .onConflictDoNothing()
      .returning();
    day = inserted[0];
    if (!day) {
      [day] = await db
        .select()
        .from(analystOperatorDaysTable)
        .where(and(eq(analystOperatorDaysTable.studentId, studentId), eq(analystOperatorDaysTable.date, date)));
    }
  }

  return day;
}

async function getEnrollmentStudent(enrollmentId: number) {
  const [enrollment] = await db
    .select({ studentId: enrollmentsTable.studentId })
    .from(enrollmentsTable)
    .where(eq(enrollmentsTable.id, enrollmentId));
  return enrollment;
}

// ─── Student endpoints ────────────────────────────────────────────────────────

router.get("/analyst-operator", async (req, res): Promise<void> => {
  if (!requireStudent(req, res)) return;
  const days = await db
    .select()
    .from(analystOperatorDaysTable)
    .where(eq(analystOperatorDaysTable.studentId, req.user!.id))
    .orderBy(desc(analystOperatorDaysTable.date));

  const summaries = await Promise.all(
    days.map(async (day) => {
      const trades = await db
        .select()
        .from(analystOperatorTradesTable)
        .where(eq(analystOperatorTradesTable.analystOperatorDayId, day.id));
      return summarizeDay(day, trades);
    }),
  );

  res.json(ListAnalystOperatorDaysResponse.parse(summaries));
});

router.get("/analyst-operator/chart", async (req, res): Promise<void> => {
  if (!requireStudent(req, res)) return;

  const query = GetAnalystOperatorChartQueryParams.safeParse(req.query);
  if (
    !query.success
    || !isValidDate(query.data.startDate)
    || !isValidDate(query.data.endDate)
    || query.data.startDate > query.data.endDate
  ) {
    res.status(400).json({ error: "Invalid chart date range" });
    return;
  }

  const selectedTags = [
    ...new Set(query.data.tags.split(",").map((tag) => tag.trim()).filter(Boolean)),
  ];
  if (
    selectedTags.length === 0
    || selectedTags.some((tag) => !ANALYST_OPERATOR_TAGS.has(tag))
  ) {
    res.status(400).json({ error: "Select at least one valid error tag" });
    return;
  }

  const days = await db
    .select()
    .from(analystOperatorDaysTable)
    .where(and(
      eq(analystOperatorDaysTable.studentId, req.user!.id),
      gte(analystOperatorDaysTable.date, query.data.startDate),
      lte(analystOperatorDaysTable.date, query.data.endDate),
    ))
    .orderBy(asc(analystOperatorDaysTable.date));

  const selectedTagSet = new Set(selectedTags);
  const chartPoints = (
    await Promise.all(
      days.map(async (day) => {
        const trades = await db
          .select()
          .from(analystOperatorTradesTable)
          .where(eq(analystOperatorTradesTable.analystOperatorDayId, day.id));

        const matchingTrades = trades.filter(
          (trade) =>
            trade.analystR !== null
            && trade.operatorR !== null
            && trade.tags.some((tag) => selectedTagSet.has(tag)),
        );
        if (matchingTrades.length === 0) return null;

        return {
          date: day.date,
          analystTotalR:
            Math.round(matchingTrades.reduce((sum, trade) => sum + trade.analystR!, 0) * 10) / 10,
          operatorTotalR:
            Math.round(matchingTrades.reduce((sum, trade) => sum + trade.operatorR!, 0) * 10) / 10,
        };
      }),
    )
  ).filter((point): point is NonNullable<typeof point> => point !== null);

  res.json(GetAnalystOperatorChartResponse.parse(chartPoints));
});

router.get("/analyst-operator/:date", async (req, res): Promise<void> => {
  if (!requireStudent(req, res)) return;
  const params = GetAnalystOperatorDayParams.safeParse(req.params);
  if (!params.success || !isValidDate(params.data.date)) {
    res.status(400).json({ error: "Invalid date format. Use YYYY-MM-DD" });
    return;
  }

  const day = await getOrCreateDay(req.user!.id, params.data.date);
  const result = await getDayWithTrades(day.id);
  res.json(GetAnalystOperatorDayResponse.parse(result));
});

router.put("/analyst-operator/:date", async (req, res): Promise<void> => {
  if (!requireStudent(req, res)) return;
  const params = UpsertAnalystOperatorDayParams.safeParse(req.params);
  const body = UpsertAnalystOperatorDayBody.safeParse(req.body);
  if (!params.success || !isValidDate(params.data.date)) {
    res.status(400).json({ error: "Invalid date format. Use YYYY-MM-DD" });
    return;
  }
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const day = await getOrCreateDay(req.user!.id, params.data.date);
  if (
    body.data.comparisonImageUrl !== undefined &&
    body.data.comparisonImageUrl !== null &&
    !body.data.comparisonImageUrl.startsWith("/objects/")
  ) {
    res.status(400).json({ error: "Comparison image must be a private uploaded object" });
    return;
  }
  if (body.data.comparisonImageUrl) {
    const [existingImage] = await db
      .select({ id: analystOperatorDaysTable.id })
      .from(analystOperatorDaysTable)
      .where(eq(analystOperatorDaysTable.comparisonImageUrl, body.data.comparisonImageUrl));
    if (existingImage && existingImage.id !== day.id) {
      res.status(409).json({ error: "This comparison image is already linked to another record" });
      return;
    }
  }
  const values: Partial<typeof analystOperatorDaysTable.$inferInsert> = {};
  if (body.data.comparisonImageUrl !== undefined) values.comparisonImageUrl = body.data.comparisonImageUrl ?? null;
  if (body.data.operatorText !== undefined) values.operatorText = body.data.operatorText ?? null;

  const [updated] = Object.keys(values).length
    ? await db
        .update(analystOperatorDaysTable)
        .set(values)
        .where(eq(analystOperatorDaysTable.id, day.id))
        .returning()
    : [day];

  const trades = await db
    .select()
    .from(analystOperatorTradesTable)
    .where(eq(analystOperatorTradesTable.analystOperatorDayId, updated.id));

  res.json(UpsertAnalystOperatorDayResponse.parse(summarizeDay(updated, trades)));
});

router.post("/analyst-operator/:date/trades", async (req, res): Promise<void> => {
  if (!requireStudent(req, res)) return;
  const params = CreateAnalystOperatorTradeParams.safeParse(req.params);
  const body = CreateAnalystOperatorTradeBody.safeParse(req.body);
  if (!params.success || !isValidDate(params.data.date)) {
    res.status(400).json({ error: "Invalid date format. Use YYYY-MM-DD" });
    return;
  }
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const day = await getOrCreateDay(req.user!.id, params.data.date);
  const trade = await db.transaction(async (tx) => {
    await tx
      .select({ id: analystOperatorDaysTable.id })
      .from(analystOperatorDaysTable)
      .where(eq(analystOperatorDaysTable.id, day.id))
      .for("update");

    const existingTrades = await tx
      .select()
      .from(analystOperatorTradesTable)
      .where(eq(analystOperatorTradesTable.analystOperatorDayId, day.id))
      .orderBy(asc(analystOperatorTradesTable.order), asc(analystOperatorTradesTable.createdAt));
    const lastTrade = existingTrades[existingTrades.length - 1];

    if (lastTrade && !isTradeComplete(lastTrade)) return null;

    const [createdTrade] = await tx
      .insert(analystOperatorTradesTable)
      .values({
        analystOperatorDayId: day.id,
        analystR: body.data.analystR ?? null,
        operatorR: body.data.operatorR ?? null,
        tags: body.data.tags ?? [],
        notes: body.data.notes ?? null,
        order: body.data.order ?? existingTrades.length,
      })
      .returning();
    return createdTrade;
  });

  if (!trade) {
    res.status(409).json({
      error: "Fill in the analyst R, operator R, and justification before adding a new trade",
    });
    return;
  }

  res.status(201).json(CreateAnalystOperatorTradeResponse.parse(serializeTrade(trade)));
});

router.put("/analyst-operator/trades/:tradeId", async (req, res): Promise<void> => {
  if (!requireStudent(req, res)) return;
  const params = UpdateAnalystOperatorTradeParams.safeParse(req.params);
  const body = UpdateAnalystOperatorTradeBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: "Invalid tradeId" });
    return;
  }
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [trade] = await db
    .select()
    .from(analystOperatorTradesTable)
    .where(eq(analystOperatorTradesTable.id, params.data.tradeId));
  if (!trade) {
    res.status(404).json({ error: "Comparison trade not found" });
    return;
  }

  const [day] = await db
    .select()
    .from(analystOperatorDaysTable)
    .where(eq(analystOperatorDaysTable.id, trade.analystOperatorDayId));
  if (!day || day.studentId !== req.user!.id) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const values: Partial<typeof analystOperatorTradesTable.$inferInsert> = {};
  if (body.data.analystR !== undefined) values.analystR = body.data.analystR ?? null;
  if (body.data.operatorR !== undefined) values.operatorR = body.data.operatorR ?? null;
  if (body.data.tags !== undefined) values.tags = body.data.tags;
  if (body.data.notes !== undefined) values.notes = body.data.notes ?? null;
  if (body.data.order !== undefined) values.order = body.data.order;

  const [updated] = Object.keys(values).length
    ? await db
        .update(analystOperatorTradesTable)
        .set(values)
        .where(eq(analystOperatorTradesTable.id, trade.id))
        .returning()
    : [trade];

  res.json(UpdateAnalystOperatorTradeResponse.parse(serializeTrade(updated)));
});

router.delete("/analyst-operator/:date", async (req, res): Promise<void> => {
  if (!requireStudent(req, res)) return;
  const params = GetAnalystOperatorDayParams.safeParse(req.params);
  if (!params.success || !isValidDate(params.data.date)) {
    res.status(400).json({ error: "Invalid date format. Use YYYY-MM-DD" });
    return;
  }

  const [day] = await db
    .select()
    .from(analystOperatorDaysTable)
    .where(
      and(
        eq(analystOperatorDaysTable.studentId, req.user!.id),
        eq(analystOperatorDaysTable.date, params.data.date),
      ),
    );

  if (!day) {
    res.status(404).json({ error: "Analyst x Operator day not found" });
    return;
  }

  // Cascade deletes trades automatically (FK onDelete: cascade)
  await db.delete(analystOperatorDaysTable).where(eq(analystOperatorDaysTable.id, day.id));
  res.sendStatus(204);
});

router.delete("/analyst-operator/trades/:tradeId", async (req, res): Promise<void> => {
  if (!requireStudent(req, res)) return;
  const params = DeleteAnalystOperatorTradeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid tradeId" });
    return;
  }

  const [trade] = await db
    .select()
    .from(analystOperatorTradesTable)
    .where(eq(analystOperatorTradesTable.id, params.data.tradeId));
  if (!trade) {
    res.status(404).json({ error: "Comparison trade not found" });
    return;
  }

  const [day] = await db
    .select()
    .from(analystOperatorDaysTable)
    .where(eq(analystOperatorDaysTable.id, trade.analystOperatorDayId));
  if (!day || day.studentId !== req.user!.id) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  await db.delete(analystOperatorTradesTable).where(eq(analystOperatorTradesTable.id, trade.id));
  res.sendStatus(204);
});

// ─── Admin and tutor read-only endpoints ──────────────────────────────────────

router.get("/admin/enrollments/:enrollmentId/analyst-operator", async (req, res): Promise<void> => {
  if (!requireTutorOrAdmin(req, res)) return;
  const params = GetAdminEnrollmentAnalystOperatorDaysParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid enrollmentId" });
    return;
  }

  const enrollment = await getEnrollmentStudent(params.data.enrollmentId);
  if (!enrollment) {
    res.status(404).json({ error: "Enrollment not found" });
    return;
  }

  const days = await db
    .select()
    .from(analystOperatorDaysTable)
    .where(eq(analystOperatorDaysTable.studentId, enrollment.studentId))
    .orderBy(desc(analystOperatorDaysTable.date));

  const summaries = await Promise.all(
    days.map(async (day) => {
      const trades = await db
        .select()
        .from(analystOperatorTradesTable)
        .where(eq(analystOperatorTradesTable.analystOperatorDayId, day.id));
      return summarizeDay(day, trades);
    }),
  );

  res.json(GetAdminEnrollmentAnalystOperatorDaysResponse.parse(summaries));
});

router.get("/admin/enrollments/:enrollmentId/analyst-operator/:date", async (req, res): Promise<void> => {
  if (!requireTutorOrAdmin(req, res)) return;
  const params = GetAdminEnrollmentAnalystOperatorDayParams.safeParse(req.params);
  if (!params.success || !isValidDate(params.data.date)) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }

  const enrollment = await getEnrollmentStudent(params.data.enrollmentId);
  if (!enrollment) {
    res.status(404).json({ error: "Enrollment not found" });
    return;
  }

  const [day] = await db
    .select()
    .from(analystOperatorDaysTable)
    .where(
      and(
        eq(analystOperatorDaysTable.studentId, enrollment.studentId),
        eq(analystOperatorDaysTable.date, params.data.date),
      ),
    );
  if (!day) {
    res.status(404).json({ error: "Analyst x Operator day not found" });
    return;
  }

  const result = await getDayWithTrades(day.id);
  res.json(GetAdminEnrollmentAnalystOperatorDayResponse.parse(result));
});

export default router;