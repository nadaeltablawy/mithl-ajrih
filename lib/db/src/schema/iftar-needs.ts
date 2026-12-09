import { pgTable, serial, text, integer, date, unique, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { charitiesTable } from "./charities";
import { restaurantsTable } from "./restaurants";

export const iftarNeedsTable = pgTable("iftar_needs", {
  id: serial("id").primaryKey(),
  charityId: integer("charity_id").notNull().references(() => charitiesTable.id),
  restaurantId: integer("restaurant_id").notNull().references(() => restaurantsTable.id),
  date: date("date", { mode: "string" }).notNull(),
  mealsTarget: integer("meals_target").notNull(),
  mealsFunded: integer("meals_funded").notNull().default(0),
  deliveryPlace: text("delivery_place").notNull(),
  deliveryTime: text("delivery_time").notNull(),
  status: text("status").notNull().default("open"),
}, (t) => [
  unique("charity_need_per_day").on(t.charityId, t.date),
  check("valid_meal_progress", sql`${t.mealsTarget} > 0 AND ${t.mealsFunded} >= 0 AND ${t.mealsFunded} <= ${t.mealsTarget}`),
  check("valid_need_status", sql`${t.status} IN ('open', 'fully funded', 'cooking', 'delivered')`),
]);
export const insertIftarNeedSchema = createInsertSchema(iftarNeedsTable).omit({ id: true });
export type IftarNeed = typeof iftarNeedsTable.$inferSelect;
