import { sql } from "drizzle-orm";
import { pgTable, serial, text, integer, timestamp, varchar, primaryKey, index, uniqueIndex, check } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { usersTable } from "./auth";

export const paTagsTable = pgTable("pa_tags", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  definition: text("definition").notNull().default(""),
  createdBy: varchar("created_by").notNull().references(() => usersTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex("pa_tags_normalized_name").on(sql`lower(btrim(${t.name}))`),
  check("pa_tags_name_nonempty", sql`length(btrim(${t.name})) between 1 and 100`),
]);

export const paImagesTable = pgTable("pa_images", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  objectPath: text("object_path").notNull().unique(),
  createdBy: varchar("created_by").notNull().references(() => usersTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  index("pa_images_recent").on(t.createdAt, t.id),
  check("pa_images_title_nonempty", sql`length(btrim(${t.title})) between 1 and 200`),
]);

export const paImageTagsTable = pgTable("pa_image_tags", {
  imageId: integer("image_id").notNull().references(() => paImagesTable.id, { onDelete: "cascade" }),
  tagId: integer("tag_id").notNull().references(() => paTagsTable.id, { onDelete: "restrict" }),
}, t => [primaryKey({ columns: [t.imageId, t.tagId] }), index("pa_image_tags_tag").on(t.tagId, t.imageId)]);

export const paUploadsTable = pgTable("pa_uploads", {
  id: text("id").primaryKey(),
  objectPath: text("object_path").notNull().unique(),
  ownerId: varchar("owner_id").notNull().references(() => usersTable.id),
  contentType: text("content_type").notNull(),
  size: integer("size").notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, t => [index("pa_uploads_expiry").on(t.expiresAt)]);

export const paFileCleanupTable = pgTable("pa_file_cleanup", {
  objectPath: text("object_path").primaryKey(),
  deleteAfter: timestamp("delete_after", { withTimezone: true }).notNull(),
}, t => [index("pa_file_cleanup_due").on(t.deleteAfter)]);

export const insertPaTagSchema = createInsertSchema(paTagsTable).omit({ id: true, createdAt: true, updatedAt: true });
export const insertPaImageSchema = createInsertSchema(paImagesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type PaTagRecord = typeof paTagsTable.$inferSelect;
export type PaImageRecord = typeof paImagesTable.$inferSelect;
