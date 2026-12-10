import { pgTable, serial, integer, text, boolean, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { restaurantsTable } from "./restaurants";

export const mealOptionsTable = pgTable("meal_options", {
  id: serial("id").primaryKey(),
  restaurantId: integer("restaurant_id").notNull().references(() => restaurantsTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull(),
  pricePerMeal: integer("price_per_meal").notNull(),
  feeds: integer("feeds").notNull().default(1),
  photoObjectPath: text("photo_object_path"),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
}, (t) => [
  check("meal_option_positive_price", sql`${t.pricePerMeal} > 0`),
  check("meal_option_positive_feeds", sql`${t.feeds} > 0`),
]);

export type MealOptionRow = typeof mealOptionsTable.$inferSelect;
