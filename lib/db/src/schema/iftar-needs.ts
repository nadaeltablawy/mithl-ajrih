import { pgTable, serial, text, integer, date, timestamp, uuid, boolean, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { charitiesTable } from "./charities";
import { restaurantsTable } from "./restaurants";
import { mealOptionsTable } from "./meal-options";

export const iftarNeedsTable = pgTable("iftar_needs", {
  id: serial("id").primaryKey(),
  charityId: integer("charity_id").notNull().references(() => charitiesTable.id),
  restaurantId: integer("restaurant_id").notNull().references(() => restaurantsTable.id),
  mealOptionId: integer("meal_option_id").references(() => mealOptionsTable.id),
  mealName: text("meal_name").notNull().default("Standard iftar box"),
  mealDescription: text("meal_description").notNull().default(""),
  date: date("date", { mode: "string" }).notNull(),
  mealsTarget: integer("meals_target").notNull(),
  mealsFunded: integer("meals_funded").notNull().default(0),
  mealsToCook: integer("meals_to_cook"),
  feeds: integer("feeds").notNull().default(1),
  pricePerMeal: integer("price_per_meal").notNull().default(85),
  deliveryPlace: text("delivery_place").notNull(),
  deliveryTime: text("delivery_time").notNull(),
  deliveryTimeHhmm: text("delivery_time_hhmm").notNull().default("16:45"),
  note: text("note").notNull().default(""),
  status: text("status").notNull().default("open"),
  demoMode: boolean("demo_mode").notNull().default(false),
  demoVisitorId: text("demo_visitor_id"),
  declineReason: text("decline_reason"),
  photoObjectPath: text("photo_object_path"),
  photoIsSample: boolean("photo_is_sample").notNull().default(false),
  trackingToken: uuid("tracking_token").notNull().defaultRandom().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  fundedAt: timestamp("funded_at", { withTimezone: true }),
  fundingClosedAt: timestamp("funding_closed_at", { withTimezone: true }),
  cookingAt: timestamp("cooking_at", { withTimezone: true }),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  receivedAt: timestamp("received_at", { withTimezone: true }),
}, (t) => [
  check("valid_meal_progress", sql`${t.mealsTarget} > 0 AND ${t.mealsFunded} >= 0 AND ${t.mealsFunded} <= ${t.mealsTarget}`),
  check("valid_need_price", sql`${t.pricePerMeal} > 0`),
  check("valid_need_feeds", sql`${t.feeds} > 0`),
  check("valid_need_status", sql`${t.status} IN ('awaiting restaurant', 'open', 'fully funded', 'ready to cook', 'cooking', 'delivered', 'declined', 'cancelled', 'not funded')`),
]);
export const insertIftarNeedSchema = createInsertSchema(iftarNeedsTable).omit({ id: true });
export type IftarNeed = typeof iftarNeedsTable.$inferSelect;
