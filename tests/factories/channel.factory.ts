import type { NewChannel } from "../../db/repositories/channel.repository";
import type { Db } from "../../db/client";
import { channels } from "../../db/schema";
import { createBusiness } from "./business.factory";
import { nextSequence } from "./sequence";

type NewChannelRow = typeof channels.$inferInsert;

export const PROVIDER_TOKEN = "sk_live_super-secret-token-1234";

function channelDefaults() {
  const n = nextSequence();
  return {
    provider: "datafy",
    externalId: `PNID-${n}`,
    phoneNumber: `55990000${n}`,
  };
}

export function buildNewChannel(
  overrides: Partial<NewChannel> & Pick<NewChannel, "businessId">,
): NewChannel {
  return { ...channelDefaults(), providerToken: PROVIDER_TOKEN, ...overrides };
}

export function buildChannel(
  overrides: Partial<NewChannelRow> & Pick<NewChannelRow, "businessId">,
): NewChannelRow {
  return { ...channelDefaults(), providerToken: Buffer.from("encrypted"), ...overrides };
}

export async function createChannel(db: Db, overrides: Partial<NewChannelRow> = {}) {
  const businessId = overrides.businessId ?? (await createBusiness(db)).id;
  const [channel] = await db
    .insert(channels)
    .values(buildChannel({ ...overrides, businessId }))
    .returning();
  return channel!;
}
