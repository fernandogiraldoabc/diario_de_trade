import { index, integer, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { usersTable } from "./auth";

export const passwordResetTokensTable = pgTable("password_reset_tokens", {
  tokenHash: varchar("token_hash", { length: 64 }).primaryKey(),
  userId: varchar("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (table) => [index("password_reset_user_idx").on(table.userId)]);

// Shared, atomic rate limiting survives process restarts and multiple replicas.
export const passwordResetLimitsTable = pgTable("password_reset_limits", {
  key: varchar("key", { length: 64 }).primaryKey(),
  count: integer("count").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const insertPasswordResetTokenSchema = createInsertSchema(passwordResetTokensTable);
export type PasswordResetToken = typeof passwordResetTokensTable.$inferSelect;
export type InsertPasswordResetToken = typeof passwordResetTokensTable.$inferInsert;

// Audit only metadata; passwords and hashes never belong in the audit trail.
export const passwordResetAuditTable = pgTable("password_reset_audit", {
  id: varchar("id").primaryKey(),
  actorId: varchar("actor_id").references(() => usersTable.id, { onDelete: "set null" }),
  targetId: varchar("target_id").references(() => usersTable.id, { onDelete: "set null" }),
  event: varchar("event").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
