import { and, asc, eq, inArray, isNotNull, isNull, lt, lte } from "drizzle-orm";
import type { Executor } from "../client";
import { channels, contacts, conversations, messages } from "../schema";

export type ClaimedConversation = {
  id: string;
  lease: Date;
  collectedData: Record<string, string>;
  workflowId: string | null;
  discardedDrafts: number;
  contact: {
    id: string;
    phone: string | null;
    customerId: string;
    humanTakeoverAt: Date | null;
  };
  channel: {
    id: string;
    provider: string;
    externalId: string;
    phoneNumber: string;
  };
};

export type GroupMessage = { id: string; externalId: string | null; attempts: number; createdAt: Date };

export class ReplyQueueRepository {
  constructor(private readonly db: Executor) {}

  // The update moves processAt forward, so a crashed worker's conversation becomes due again after the lease.
  async claimDueConversations({
    now,
    leaseMs,
    limit,
  }: {
    now: Date;
    leaseMs: number;
    limit: number;
  }) {
    const lease = new Date(now.getTime() + leaseMs);
    const dueConversationIds = this.db
      .select({ id: conversations.id })
      .from(conversations)
      .where(
        and(
          isNotNull(conversations.processAt),
          lte(conversations.processAt, now),
        ),
      )
      .orderBy(asc(conversations.processAt))
      .limit(limit)
      .for("update", { skipLocked: true });

    const claimed = await this.db
      .update(conversations)
      .set({ processAt: lease })
      .where(inArray(conversations.id, dueConversationIds))
      .returning({ id: conversations.id });

    if (claimed.length === 0) return [];

    const rows = await this.db
      .select({
        id: conversations.id,
        collectedData: conversations.collectedData,
        workflowId: conversations.workflowId,
        discardedDrafts: conversations.discardedDrafts,
        contact: {
          id: contacts.id,
          phone: contacts.phone,
          customerId: contacts.customerId,
          humanTakeoverAt: contacts.humanTakeoverAt,
        },
        channel: {
          id: channels.id,
          provider: channels.provider,
          externalId: channels.externalId,
          phoneNumber: channels.phoneNumber,
        },
      })
      .from(conversations)
      .innerJoin(contacts, eq(contacts.id, conversations.contactId))
      .innerJoin(channels, eq(channels.id, contacts.channelId))
      .where(
        inArray(
          conversations.id,
          claimed.map(({ id }) => id),
        ),
      );

    return rows.map((row): ClaimedConversation => ({ ...row, lease }));
  }

  async saveIntake(id: string, intake: { workflowId: string; collectedData: Record<string, string> }) {
    await this.db.update(conversations).set(intake).where(eq(conversations.id, id));
  }

  unansweredCustomerMessages(conversationId: string): Promise<GroupMessage[]> {
    return this.db
      .select({
        id: messages.id,
        externalId: messages.externalId,
        attempts: messages.attempts,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .where(
        and(
          eq(messages.conversationId, conversationId),
          eq(messages.sender, "customer"),
          isNull(messages.answeredAt),
          isNull(messages.failedAt),
        ),
      )
      .orderBy(asc(messages.createdAt));
  }

  // Postgres keeps microseconds and a Date keeps milliseconds, so the bound goes 1 ms past the last message.
  history(conversationId: string, upTo: Date) {
    return this.db
      .select({ sender: messages.sender, body: messages.body })
      .from(messages)
      .where(
        and(
          eq(messages.conversationId, conversationId),
          lt(messages.createdAt, new Date(upTo.getTime() + 1)),
        ),
      )
      .orderBy(asc(messages.createdAt), asc(messages.id));
  }

  async markMessagesAnswered(ids: string[], answeredAt: Date) {
    await this.db
      .update(messages)
      .set({ answeredAt })
      .where(inArray(messages.id, ids));
  }

  async markMessagesUnanswered(ids: string[]) {
    await this.db
      .update(messages)
      .set({ answeredAt: null })
      .where(inArray(messages.id, ids));
  }

  async markMessagesFailed(
    ids: string[],
    failedAt: Date,
    errorCode: string | null = null,
  ) {
    await this.db
      .update(messages)
      .set({ failedAt, errorCode })
      .where(inArray(messages.id, ids));
  }

  async recordDeliverMessageAttempt(ids: string[], attempts: number) {
    await this.db
      .update(messages)
      .set({ attempts })
      .where(inArray(messages.id, ids));
  }

  // The lease check keeps a newer processAt, set by an incoming message, untouched.
  async releaseConversation(id: string, lease: Date) {
    await this.setConversationProcessAt(id, lease, null);
  }

  async rescheduleConversation(id: string, lease: Date, processAt: Date) {
    await this.setConversationProcessAt(id, lease, processAt);
  }

  private async setConversationProcessAt(
    id: string,
    lease: Date,
    processAt: Date | null,
  ) {
    await this.db
      .update(conversations)
      .set({ processAt })
      .where(and(eq(conversations.id, id), eq(conversations.processAt, lease)));
  }
}
