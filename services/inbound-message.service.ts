import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "../db/client";
import { channels, contacts, conversations, messages } from "../db/schema";
import type { WhatsappEvent } from "../src/whatsapp/provider";

const CONVERSATION_IDLE_LIMIT_MS = 24 * 60 * 60 * 1000;
const REPLY_DELAY_MS = 10_000;

export type SaveResult = "saved" | "duplicate" | "unknown_channel" | "ignored";

export async function saveInboundEvent(
  db: Db,
  event: WhatsappEvent,
  now = new Date(),
): Promise<SaveResult> {
  if (event.sender !== "customer") return "ignored";

  return db.transaction(async (tx) => {
    const [channel] = await tx
      .select({ id: channels.id })
      .from(channels)
      .where(and(eq(channels.provider, "datafy"), eq(channels.externalId, event.channelExternalId)));
    if (!channel) return "unknown_channel";

    await tx
      .insert(contacts)
      .values({ channelId: channel.id, customerId: event.customerId, phone: event.fromPhone })
      .onConflictDoNothing();
    // The row lock makes two messages of one customer run one after the other.
    const [contact] = await tx
      .select({ id: contacts.id })
      .from(contacts)
      .where(and(eq(contacts.channelId, channel.id), eq(contacts.customerId, event.customerId)))
      .for("update");

    const [known] = await tx
      .select({ id: messages.id })
      .from(messages)
      .innerJoin(conversations, eq(conversations.id, messages.conversationId))
      .where(and(eq(conversations.contactId, contact!.id), eq(messages.externalId, event.externalId)));
    if (known) return "duplicate";

    const conversationId = await openConversation(tx, contact!.id, now);

    await tx.insert(messages).values({
      conversationId,
      externalId: event.externalId,
      sender: "customer",
      fromPhone: event.fromPhone,
      toPhone: event.toPhone,
      body: event.body,
    });
    await tx
      .update(conversations)
      .set({ lastMessageAt: now, processAt: new Date(now.getTime() + REPLY_DELAY_MS) })
      .where(eq(conversations.id, conversationId));

    return "saved";
  });
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

async function openConversation(tx: Tx, contactId: string, now: Date) {
  const [open] = await tx
    .select({ id: conversations.id, lastMessageAt: conversations.lastMessageAt })
    .from(conversations)
    .where(and(eq(conversations.contactId, contactId), isNull(conversations.endedAt)));

  if (open && now.getTime() - open.lastMessageAt.getTime() <= CONVERSATION_IDLE_LIMIT_MS) {
    return open.id;
  }
  if (open) {
    await tx
      .update(conversations)
      .set({ endedAt: now, processAt: null })
      .where(eq(conversations.id, open.id));
  }

  const [created] = await tx
    .insert(conversations)
    .values({ contactId, lastMessageAt: now })
    .returning({ id: conversations.id });
  return created!.id;
}
