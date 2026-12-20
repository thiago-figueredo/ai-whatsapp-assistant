import { and, eq } from "drizzle-orm";
import type { Executor } from "../client";
import { conversations, messages } from "../schema";

type NewMessage = typeof messages.$inferInsert;

export class MessageRepository {
  constructor(private readonly db: Executor) {}

  async existsForContact(contactId: string, externalId: string) {
    const [found] = await this.db
      .select({ id: messages.id })
      .from(messages)
      .innerJoin(conversations, eq(conversations.id, messages.conversationId))
      .where(and(eq(conversations.contactId, contactId), eq(messages.externalId, externalId)));
    return found !== undefined;
  }

  async insert(message: NewMessage) {
    const [row] = await this.db.insert(messages).values(message).returning({ id: messages.id });
    return row!.id;
  }
}
