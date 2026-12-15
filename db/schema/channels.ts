import { pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { businesses } from "./businesses";
import { bytea, createdAt } from "./columns";

export const channels = pgTable(
  "channels",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id),
    provider: text("provider").notNull(),
    externalId: text("external_id").notNull(),
    phoneNumber: text("phone_number").notNull(),
    credentials: bytea("credentials").notNull(),
    createdAt: createdAt(),
  },
  (t) => [unique("channels_provider_external_id_unique").on(t.provider, t.externalId)],
);
