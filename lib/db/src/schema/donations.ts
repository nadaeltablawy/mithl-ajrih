import { pgTable, serial, text, integer, boolean, timestamp, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { iftarNeedsTable } from "./iftar-needs";

export const donationsTable = pgTable("donations", {
  id: serial("id").primaryKey(),
  needId: integer("need_id").notNull().references(() => iftarNeedsTable.id),
  meals: integer("meals").notNull(),
  amount: integer("amount").notNull(),
  donorName: text("donor_name"),
  anonymous: boolean("anonymous").notNull().default(true),
  dedicationType: text("dedication_type").notNull().default("myself"),
  dedicationName: text("dedication_name"),
  dedicationMessage: text("dedication_message"),
  completedIftar: boolean("completed_iftar").notNull().default(false),
  requestId: text("request_id").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [check("positive_donation", sql`${t.meals} > 0 AND ${t.amount} > 0`)]);
export const insertDonationSchema = createInsertSchema(donationsTable).omit({ id: true, createdAt: true });
export type Donation = typeof donationsTable.$inferSelect;
