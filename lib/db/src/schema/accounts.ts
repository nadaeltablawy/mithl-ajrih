import { pgTable, serial, text, integer, timestamp, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { charitiesTable } from "./charities";
import { restaurantsTable } from "./restaurants";

export const accountsTable = pgTable("accounts", {
  id: serial("id").primaryKey(),
  role: text("role").notNull(),
  organizationName: text("organization_name").notNull(),
  contactPerson: text("contact_person").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  phone: text("phone"),
  neighborhood: text("neighborhood").notNull(),
  charityId: integer("charity_id").unique().references(() => charitiesTable.id),
  restaurantId: integer("restaurant_id").unique().references(() => restaurantsTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("valid_account_role", sql`${t.role} IN ('charity', 'restaurant')`),
]);

export const insertAccountSchema = createInsertSchema(accountsTable).omit({ id: true, createdAt: true });
export type AccountRow = typeof accountsTable.$inferSelect;
