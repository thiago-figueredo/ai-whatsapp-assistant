import { jsonb, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import type { IntakeField } from "../../schemas/business-config.schema";
import { businesses } from "./businesses";
import { createdAt, updatedAt } from "./columns";

export const workflows = pgTable(
  "workflows",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id),
    slug: text("slug").notNull(),
    whenToUse: text("when_to_use").notNull(),
    intakeFields: jsonb("intake_fields").$type<IntakeField[]>().notNull().default([]),
    completionMessage: text("completion_message").notNull(),
    welcomeMessage: text("welcome_message"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [unique("workflows_business_id_slug_unique").on(t.businessId, t.slug)],
);
