import { integer, pgEnum, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { createdAt, updatedAt } from "./columns";
import { conversations } from "./conversations";

export const messageSender = pgEnum("message_sender", ["customer", "bot", "team"]);

export const messageStatus = pgEnum("message_status", ["pending", "sent", "delivered", "read", "failed", "unconfirmed"]);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id),
    externalId: text("external_id"),
    sender: messageSender("sender").notNull(),
    // "from" and "to" are SQL reserved words. Phones can be missing.
    fromPhone: text("from_phone"),
    toPhone: text("to_phone"),
    body: text("body").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    failedAt: timestamp("failed_at", { withTimezone: true }),
    status: messageStatus("status"),
    errorCode: text("error_code"),
    attempts: integer("attempts").notNull().default(0),
  },
  (t) => [unique("messages_conversation_id_external_id_unique").on(t.conversationId, t.externalId)],
);
