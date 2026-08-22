import { pgTable, serial, text, boolean, integer, timestamp, jsonb, pgEnum, doublePrecision, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./auth";

export const materialTypeEnum = pgEnum("material_type", ["pdf", "form", "checklist"]);

export const coursesTable = pgTable("courses", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  thumbnailUrl: text("thumbnail_url"),
  published: boolean("published").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const modulesTable = pgTable("modules", {
  id: serial("id").primaryKey(),
  courseId: integer("course_id")
    .notNull()
    .references(() => coursesTable.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  order: integer("order").notNull().default(0),
  isUnlocked: boolean("is_unlocked").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const materialsTable = pgTable("materials", {
  id: serial("id").primaryKey(),
  moduleId: integer("module_id")
    .notNull()
    .references(() => modulesTable.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  type: materialTypeEnum("type").notNull(),
  fileUrl: text("file_url"),
  content: jsonb("content"),
  order: integer("order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const enrollmentsTable = pgTable("enrollments", {
  id: serial("id").primaryKey(),
  studentId: text("student_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  courseId: integer("course_id")
    .notNull()
    .references(() => coursesTable.id, { onDelete: "cascade" }),
  enrolledAt: timestamp("enrolled_at", { withTimezone: true }).notNull().defaultNow(),
});

export const progressTable = pgTable("progress", {
  id: serial("id").primaryKey(),
  enrollmentId: integer("enrollment_id")
    .notNull()
    .references(() => enrollmentsTable.id, { onDelete: "cascade" }),
  materialId: integer("material_id")
    .notNull()
    .references(() => materialsTable.id, { onDelete: "cascade" }),
  completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
});

export const formResponsesTable = pgTable("form_responses", {
  id: serial("id").primaryKey(),
  enrollmentId: integer("enrollment_id")
    .notNull()
    .references(() => enrollmentsTable.id, { onDelete: "cascade" }),
  materialId: integer("material_id")
    .notNull()
    .references(() => materialsTable.id, { onDelete: "cascade" }),
  response: jsonb("response").notNull().default({}),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
});

export const checklistResponsesTable = pgTable("checklist_responses", {
  id: serial("id").primaryKey(),
  enrollmentId: integer("enrollment_id")
    .notNull()
    .references(() => enrollmentsTable.id, { onDelete: "cascade" }),
  materialId: integer("material_id")
    .notNull()
    .references(() => materialsTable.id, { onDelete: "cascade" }),
  checkedItems: text("checked_items").array().notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

// ─── Journal ──────────────────────────────────────────────────────────────────

export const journalDaysTable = pgTable("journal_days", {
  id: serial("id").primaryKey(),
  studentId: text("student_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  date: text("date").notNull(), // YYYY-MM-DD
  bestOfDay: text("best_of_day"),
  worstOfDay: text("worst_of_day"),
  performanceImageUrl: text("performance_image_url"),
  performanceText: text("performance_text"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const journalTradesTable = pgTable("journal_trades", {
  id: serial("id").primaryKey(),
  journalDayId: integer("journal_day_id")
    .notNull()
    .references(() => journalDaysTable.id, { onDelete: "cascade" }),
  imageUrl: text("image_url"),
  text: text("text"),
  order: integer("order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── Analyst x Operator ───────────────────────────────────────────────────────

export const analystOperatorDaysTable = pgTable(
  "analyst_operator_days",
  {
    id: serial("id").primaryKey(),
    studentId: text("student_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    date: text("date").notNull(), // YYYY-MM-DD
    comparisonImageUrl: text("comparison_image_url"),
    operatorText: text("operator_text"),
    tags: text("tags").array().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [uniqueIndex("analyst_operator_days_student_date_unique").on(table.studentId, table.date)],
);

export const analystOperatorTradesTable = pgTable("analyst_operator_trades", {
  id: serial("id").primaryKey(),
  analystOperatorDayId: integer("analyst_operator_day_id")
    .notNull()
    .references(() => analystOperatorDaysTable.id, { onDelete: "cascade" }),
  analystR: doublePrecision("analyst_r"),
  operatorR: doublePrecision("operator_r"),
  tags: text("tags").array().notNull().default([]),
  notes: text("notes"),
  order: integer("order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertCourseSchema = createInsertSchema(coursesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertCourse = z.infer<typeof insertCourseSchema>;
export type Course = typeof coursesTable.$inferSelect;

export const insertModuleSchema = createInsertSchema(modulesTable).omit({ id: true, createdAt: true });
export type InsertModule = z.infer<typeof insertModuleSchema>;
export type Module = typeof modulesTable.$inferSelect;

export const insertMaterialSchema = createInsertSchema(materialsTable).omit({ id: true, createdAt: true });
export type InsertMaterial = z.infer<typeof insertMaterialSchema>;
export type Material = typeof materialsTable.$inferSelect;
