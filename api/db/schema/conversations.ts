import { sql } from "drizzle-orm";
import { index, integer, jsonb, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";
import { createdAt, updatedAt } from "./columns";
import { contacts } from "./contacts";
import { workflows } from "./workflows";

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contactId: uuid("contact_id")
      .notNull()
      .references(() => contacts.id),
    workflowId: uuid("workflow_id").references(() => workflows.id),
    collectedData: jsonb("collected_data").$type<Record<string, string>>().notNull().default({}),
    discardedDrafts: integer("discarded_drafts").notNull().default(0),
    processAt: timestamp("process_at", { withTimezone: true }),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("conversations_process_at_idx")
      .on(t.processAt)
      .where(sql`${t.processAt} is not null`),
  ],
);
