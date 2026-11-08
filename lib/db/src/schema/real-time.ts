import { date, doublePrecision, index, integer, jsonb, pgTable, serial, text, timestamp, uuid, varchar, boolean } from "drizzle-orm/pg-core";
import { usersTable } from "./auth";

export const rtCategoriesTable = pgTable("rt_categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  active: boolean("active").notNull().default(true),
  position: integer("position").notNull().default(0),
});
export const rtEventsTable = pgTable("rt_events", {
  id: serial("id").primaryKey(),
  categoryId: integer("category_id").notNull().references(() => rtCategoriesTable.id),
  name: text("name").notNull(),
  kind: text("kind").notNull(),
  reminder: text("reminder").notNull().default(""),
  unit: text("unit").notNull().default(""),
  minimum: doublePrecision("minimum"),
  maximum: doublePrecision("maximum"),
  options: jsonb("options").notNull().default([]),
  active: boolean("active").notNull().default(true),
  position: integer("position").notNull().default(0),
  version: integer("version").notNull().default(1),
});
export const rtEntriesTable = pgTable("rt_entries", {
  id: uuid("id").primaryKey(),
  studentId: varchar("student_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  date: date("date", { mode: "string" }).notNull(),
  eventId: integer("event_id").notNull().references(() => rtEventsTable.id),
  snapshot: jsonb("snapshot").notNull(),
  value: text("value").notNull(),
  revision: integer("revision").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [index("rt_entries_day").on(t.studentId, t.date, t.createdAt, t.id), index("rt_entries_event").on(t.eventId)]);
