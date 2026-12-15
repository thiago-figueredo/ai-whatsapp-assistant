import type { Db } from "../../db/client";
import { conversations } from "../../db/schema";
import { createContact } from "./contact.factory";

type NewConversation = typeof conversations.$inferInsert;

export function buildConversation(
  overrides: Partial<NewConversation> & Pick<NewConversation, "contactId">,
): NewConversation {
  return { ...overrides };
}

export async function createConversation(db: Db, overrides: Partial<NewConversation> = {}) {
  const contactId = overrides.contactId ?? (await createContact(db)).id;
  const [conversation] = await db
    .insert(conversations)
    .values(buildConversation({ ...overrides, contactId }))
    .returning();
  return conversation!;
}
