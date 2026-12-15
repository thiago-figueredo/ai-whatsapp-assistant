import { sql } from "drizzle-orm";
import { index, jsonb, pgTable, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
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
    processAt: timestamp("process_at", { withTimezone: true }),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // The database enforces the rule, so a bug in the code cannot open two conversations.
    uniqueIndex("conversations_one_open_per_contact")
      .on(t.contactId)
      .where(sql`${t.endedAt} is null`),
    index("conversations_process_at_idx")
      .on(t.processAt)
      .where(sql`${t.processAt} is not null`),
  ],
);
