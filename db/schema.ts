import { sql } from "drizzle-orm";
import {
  customType,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { Assistant, IntakeField, Profile } from "../schemas/business-config.schema";

// The token is encrypted in SQL with pgcrypto (see Step 2). The app never sees plain text here.
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const businesses = pgTable("businesses", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  profile: jsonb("profile").$type<Profile>().notNull(),
  assistant: jsonb("assistant").$type<Assistant>().notNull(),
  createdAt: createdAt(),
});

export const channels = pgTable(
  "channels",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id),
    // A value such as "datafy". It is not a column name.
    provider: text("provider").notNull(),
    // The provider id of the number (WhatsApp phone_number_id).
    externalId: text("external_id").notNull(),
    phoneNumber: text("phone_number").notNull(),
    credentials: bytea("credentials").notNull(),
    createdAt: createdAt(),
  },
  (t) => [unique("channels_provider_external_id_unique").on(t.provider, t.externalId)],
);

export const workflows = pgTable(
  "workflows",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id),
    key: text("key").notNull(),
    whenToUse: text("when_to_use").notNull(),
    intakeFields: jsonb("intake_fields").$type<IntakeField[]>().notNull().default([]),
    completionMessage: text("completion_message").notNull(),
    createdAt: createdAt(),
  },
  (t) => [unique("workflows_business_id_key_unique").on(t.businessId, t.key)],
);

export const contacts = pgTable(
  "contacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    channelId: uuid("channel_id")
      .notNull()
      .references(() => channels.id),
    // The provider user id (BSUID). The phone can be missing, so it is not the key.
    customerId: text("customer_id").notNull(),
    phone: text("phone"),
    // Set when the team takes over. It is permanent until someone clears it by SQL.
    humanSince: timestamp("human_since", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [unique("contacts_channel_id_customer_id_unique").on(t.channelId, t.customerId)],
);

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contactId: uuid("contact_id")
      .notNull()
      .references(() => contacts.id),
    // Empty until the bot picks a workflow.
    workflowId: uuid("workflow_id").references(() => workflows.id),
    collectedData: jsonb("collected_data").$type<Record<string, string>>().notNull().default({}),
    // The worker answers when processAt has passed. Empty means nothing to answer.
    processAt: timestamp("process_at", { withTimezone: true }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (t) => [
    // One open conversation per contact.
    uniqueIndex("conversations_one_open_per_contact")
      .on(t.contactId)
      .where(sql`${t.endedAt} is null`),
    index("conversations_process_at_idx")
      .on(t.processAt)
      .where(sql`${t.processAt} is not null`),
  ],
);

export const messageSender = pgEnum("message_sender", ["customer", "bot", "team"]);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id),
    // The provider message id (wamid).
    externalId: text("external_id").notNull(),
    sender: messageSender("sender").notNull(),
    // "from" and "to" are SQL reserved words. Phones can be missing.
    fromPhone: text("from_phone"),
    toPhone: text("to_phone"),
    body: text("body").notNull(),
    createdAt: createdAt(),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    failedAt: timestamp("failed_at", { withTimezone: true }),
    attempts: integer("attempts").notNull().default(0),
  },
  (t) => [unique("messages_conversation_id_external_id_unique").on(t.conversationId, t.externalId)],
);
