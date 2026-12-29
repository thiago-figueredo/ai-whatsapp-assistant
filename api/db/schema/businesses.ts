import { jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import type { AIAssistant } from "../../schemas/business-config.schema";
import { createdAt, updatedAt } from "./columns";

export const businesses = pgTable("businesses", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  summary: text("summary").notNull(),
  services: text("services").array().notNull(),
  aiAssistant: jsonb("ai_assistant").$type<AIAssistant>().notNull(),
  welcomeMessage: text("welcome_message"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
