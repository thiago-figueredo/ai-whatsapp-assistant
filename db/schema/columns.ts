import { customType, timestamp } from "drizzle-orm/pg-core";

// The token is encrypted in SQL with pgcrypto, so the app never handles plain text here.
export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

export const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
