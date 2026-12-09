import { pgTable, serial, text } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const charitiesTable = pgTable("charities", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  neighborhood: text("neighborhood").notNull(),
  description: text("description").notNull(),
  logoInitial: text("logo_initial").notNull(),
});
export const insertCharitySchema = createInsertSchema(charitiesTable).omit({ id: true });
export type Charity = typeof charitiesTable.$inferSelect;
