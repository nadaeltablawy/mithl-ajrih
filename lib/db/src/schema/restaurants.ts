import { pgTable, serial, text, integer, boolean, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";

export const restaurantsTable = pgTable("restaurants", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  neighborhood: text("neighborhood").notNull(),
  mealDescription: text("meal_description").notNull(),
  pricePerMeal: integer("price_per_meal").notNull(),
  dailyCapacity: integer("daily_capacity").notNull(),
  demoMode: boolean("demo_mode").notNull().default(false),
}, (t) => [
  check("restaurant_positive_price", sql`${t.pricePerMeal} > 0`),
  check("restaurant_positive_capacity", sql`${t.dailyCapacity} > 0`),
]);
export const insertRestaurantSchema = createInsertSchema(restaurantsTable).omit({ id: true });
export type Restaurant = typeof restaurantsTable.$inferSelect;
