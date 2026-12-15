import { pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { businesses } from "./businesses";
import { bytea, createdAt, updatedAt } from "./columns";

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
    providerToken: bytea("provider_token").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [unique("channels_provider_external_id_unique").on(t.provider, t.externalId)],
);
