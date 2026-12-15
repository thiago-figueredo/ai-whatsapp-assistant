import type { Db } from "../../db/client";
import { contacts } from "../../db/schema";
import { createChannel } from "./channel.factory";
import { nextSequence } from "./sequence";

type NewContact = typeof contacts.$inferInsert;

export function buildContact(overrides: Partial<NewContact> & Pick<NewContact, "channelId">): NewContact {
  return { customerId: `customer-${nextSequence()}`, ...overrides };
}

export async function createContact(db: Db, overrides: Partial<NewContact> = {}) {
  const channelId = overrides.channelId ?? (await createChannel(db)).id;
  const [contact] = await db
    .insert(contacts)
    .values(buildContact({ ...overrides, channelId }))
    .returning();
  return contact!;
}
