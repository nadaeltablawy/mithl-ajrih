import { pgTable, integer, date } from "drizzle-orm/pg-core";

export const demoSeedStateTable = pgTable("demo_seed_state", {
  id: integer("id").primaryKey(),
  resetDate: date("reset_date", { mode: "string" }).notNull(),
});
