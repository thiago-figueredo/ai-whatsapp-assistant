import { pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { channels } from "./channels";
import { createdAt } from "./columns";

export const contacts = pgTable(
  "contacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    channelId: uuid("channel_id")
      .notNull()
      .references(() => channels.id),
    // The phone can be missing, so the provider user id is the key.
    customerId: text("customer_id").notNull(),
    phone: text("phone"),
    humanSince: timestamp("human_since", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [unique("contacts_channel_id_customer_id_unique").on(t.channelId, t.customerId)],
);
