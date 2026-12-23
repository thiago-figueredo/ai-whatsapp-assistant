import { desc, eq } from "drizzle-orm";
import type { Executor } from "../client";
import { conversations } from "../schema";

export class ConversationRepository {
  constructor(private readonly db: Executor) {}

  async findLatest(contactId: string) {
    const [conversation] = await this.db
      .select({ id: conversations.id, lastMessageAt: conversations.lastMessageAt })
      .from(conversations)
      .where(eq(conversations.contactId, contactId))
      .orderBy(desc(conversations.lastMessageAt))
      .limit(1);
    return conversation;
  }

  async create(contactId: string, lastMessageAt: Date) {
    const [created] = await this.db
      .insert(conversations)
      .values({ contactId, lastMessageAt })
      .returning({ id: conversations.id });
    return created!.id;
  }

  async setDiscardedDrafts(id: string, discardedDrafts: number) {
    await this.db.update(conversations).set({ discardedDrafts }).where(eq(conversations.id, id));
  }

  async scheduleReply(id: string, { lastMessageAt, processAt }: { lastMessageAt: Date; processAt: Date }) {
    await this.db.update(conversations).set({ lastMessageAt, processAt }).where(eq(conversations.id, id));
  }
}
