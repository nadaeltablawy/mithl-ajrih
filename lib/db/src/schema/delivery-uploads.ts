import { pgTable, text, integer, timestamp } from "drizzle-orm/pg-core";
import { iftarNeedsTable } from "./iftar-needs";
import { accountsTable } from "./accounts";

export const deliveryUploadsTable = pgTable("delivery_uploads", {
  objectPath: text("object_path").primaryKey(),
  purpose: text("purpose").notNull().default("delivery"),
  needId: integer("need_id").references(() => iftarNeedsTable.id, { onDelete: "cascade" }),
  accountId: integer("account_id").notNull().references(() => accountsTable.id, { onDelete: "cascade" }),
  contentType: text("content_type").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type DeliveryUploadRow = typeof deliveryUploadsTable.$inferSelect;
