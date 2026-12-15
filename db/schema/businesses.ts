import { jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import type { Assistant } from "../../schemas/business-config.schema";
import { createdAt, updatedAt } from "./columns";

export const businesses = pgTable("businesses", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  summary: text("summary").notNull(),
  services: text("services").array().notNull(),
  assistant: jsonb("assistant").$type<Assistant>().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
