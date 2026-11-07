import { bigint, boolean, date, integer, pgTable, primaryKey, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { usersTable } from "./auth";

const owner = () => varchar("student_id").notNull().references(() => usersTable.id, { onDelete: "cascade" });
export const comparisonReferencesTable = pgTable("comparison_references", {
  date: date("date", { mode: "string" }).primaryKey(),
  potentialCents: bigint("potential_cents", { mode: "number" }),
  swings: integer("swings"),
  scalps: integer("scalps"),
  updatedBy: varchar("updated_by").references(() => usersTable.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const comparisonWeeksTable = pgTable("comparison_weeks", {
  studentId: owner(),
  weekStart: date("week_start", { mode: "string" }).notNull(),
  riskCents: bigint("risk_cents", { mode: "number" }),
}, t => [primaryKey({ columns: [t.studentId, t.weekStart] })]);
export const comparisonDaysTable = pgTable("comparison_days", {
  studentId: owner(),
  date: date("date", { mode: "string" }).notNull(),
  analystSwings: integer("analyst_swings"),
  analystScalps: integer("analyst_scalps"),
  traderSwings: integer("trader_swings"),
  traderScalps: integer("trader_scalps"),
  notes: text("notes").notNull().default(""),
  chartPath: text("chart_path"),
  resultCents: bigint("result_cents", { mode: "number" }),
  resultSource: text("result_source"),
  resultSourcePath: text("result_source_path"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.studentId, t.date] })]);
export const comparisonUploadsTable = pgTable("comparison_uploads", {
  id: uuid("id").primaryKey(),
  ownerId: varchar("owner_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  objectPath: text("object_path").notNull(),
  contentType: text("content_type").notNull(),
  size: integer("size").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumed: boolean("consumed").notNull().default(false),
});
export const comparisonExtractionsTable = pgTable("comparison_extractions", {
  id: uuid("id").primaryKey(),
  studentId: owner(),
  date: date("date", { mode: "string" }).notNull(),
  sourcePath: text("source_path").notNull(),
  valueCents: bigint("value_cents", { mode: "number" }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
