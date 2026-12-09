import { pgTable, text, integer, timestamp } from "drizzle-orm/pg-core";
import { accountsTable } from "./accounts";

export const sessionsTable = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  accountId: integer("account_id").notNull().references(() => accountsTable.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type SessionRow = typeof sessionsTable.$inferSelect;
