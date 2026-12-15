import type { Db } from "../../db/client";
import { messages } from "../../db/schema";
import { createConversation } from "./conversation.factory";
import { nextSequence } from "./sequence";

type NewMessage = typeof messages.$inferInsert;

export function buildMessage(
  overrides: Partial<NewMessage> & Pick<NewMessage, "conversationId">,
): NewMessage {
  return {
    externalId: `wamid.${nextSequence()}`,
    sender: "customer",
    body: "hi",
    ...overrides,
  };
}

export async function createMessage(db: Db, overrides: Partial<NewMessage> = {}) {
  const conversationId = overrides.conversationId ?? (await createConversation(db)).id;
  const [message] = await db
    .insert(messages)
    .values(buildMessage({ ...overrides, conversationId }))
    .returning();
  return message!;
}
