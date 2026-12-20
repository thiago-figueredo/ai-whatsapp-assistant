import { and, eq, inArray } from "drizzle-orm";
import type { Executor } from "../client";
import { channels, contacts, conversations, messages } from "../schema";

type DeliveryStatus = "sent" | "delivered" | "read" | "failed";

const RANK = { pending: 0, sent: 1, delivered: 2, read: 3 } as const;

export class OutboxRepository {
  constructor(private readonly db: Executor) {}

  async insertPending(message: { conversationId: string; fromPhone: string; toPhone: string | null; body: string }) {
    const [row] = await this.db
      .insert(messages)
      .values({ ...message, sender: "bot", status: "pending" })
      .returning({ id: messages.id });
    return row!.id;
  }

  async markSent(id: string, externalId: string) {
    await this.db.update(messages).set({ externalId, status: "sent" }).where(eq(messages.id, id));
  }

  async delete(id: string) {
    await this.db.delete(messages).where(eq(messages.id, id));
  }

  async markUnconfirmed(ids: string[]) {
    await this.db.update(messages).set({ status: "unconfirmed" }).where(inArray(messages.id, ids));
  }

  async pendingIds(conversationId: string) {
    const rows = await this.db
      .select({ id: messages.id })
      .from(messages)
      .where(
        and(eq(messages.conversationId, conversationId), eq(messages.sender, "bot"), eq(messages.status, "pending")),
      );
    return rows.map(({ id }) => id);
  }

  async applyStatus(props: {
    channelExternalId: string;
    externalId: string;
    status: DeliveryStatus;
    errorCode: string | null;
    at: Date;
  }) {
    const [found] = await this.db
      .select({ id: messages.id, status: messages.status, conversationId: messages.conversationId })
      .from(messages)
      .innerJoin(conversations, eq(conversations.id, messages.conversationId))
      .innerJoin(contacts, eq(contacts.id, conversations.contactId))
      .innerJoin(channels, eq(channels.id, contacts.channelId))
      .where(
        and(
          eq(channels.externalId, props.channelExternalId),
          eq(messages.externalId, props.externalId),
          eq(messages.sender, "bot"),
        ),
      )
      .for("update", { of: messages });
    if (!found || !isNewer(found.status, props.status)) return undefined;

    await this.db
      .update(messages)
      .set(
        props.status === "failed"
          ? { status: "failed", failedAt: props.at, errorCode: props.errorCode }
          : { status: props.status },
      )
      .where(eq(messages.id, found.id));
    return { messageId: found.id, conversationId: found.conversationId };
  }
}

function isNewer(current: string | null, next: DeliveryStatus) {
  if (current !== "pending" && current !== "sent" && current !== "delivered" && current !== "read") return false;
  if (next === "failed") return current === "pending" || current === "sent";
  return RANK[next] > RANK[current];
}
