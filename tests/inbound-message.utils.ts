import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { contacts, conversations, messages } from "../db/schema";
import type { WhatsappEvent } from "../src/whatsapp/provider";
import { nextSequence } from "./factories/sequence";

export const HOUR_MS = 60 * 60 * 1000;

export function buildWhatsappEvent(
  overrides: Partial<WhatsappEvent> & Pick<WhatsappEvent, "channelExternalId">,
): WhatsappEvent {
  return {
    sender: "customer",
    externalId: `wamid.${nextSequence()}`,
    customerId: "5599",
    fromPhone: "5599",
    toPhone: "5511",
    body: "hi",
    ...overrides,
  };
}

export const allContacts = (db: Db) => db.select().from(contacts);
export const allConversations = (db: Db) => db.select().from(conversations);
export const allMessages = (db: Db) => db.select().from(messages);

export async function conversationOf(db: Db, id: string) {
  const [conversation] = await db.select().from(conversations).where(eq(conversations.id, id));
  return conversation!;
}

export async function contactById(db: Db, id: string) {
  const [contact] = await db.select().from(contacts).where(eq(contacts.id, id));
  return contact!;
}
