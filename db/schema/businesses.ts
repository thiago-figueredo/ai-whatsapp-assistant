import { jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import type { Assistant, Profile } from "../../schemas/business-config.schema";
import { createdAt } from "./columns";

export const businesses = pgTable("businesses", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  profile: jsonb("profile").$type<Profile>().notNull(),
  assistant: jsonb("assistant").$type<Assistant>().notNull(),
  createdAt: createdAt(),
});
