import type { ClaimedConversation, GroupMessage } from "../db/repositories/reply-queue.repository";
import type { TransactionRunner } from "../db/repositories/transaction-runner";
import type { PromptInput } from "../prompts/generic-assistant.prompt";
import { SendOutcomeUnknownError, type WhatsappProvider } from "../src/whatsapp/provider";
import { SendFailedError } from "../src/whatsapp/send-error";
import { AssistantReplyService, type Generate } from "./assistant-reply.service";

const LEASE_MS = 5 * 60 * 1000;
const CLAIM_LIMIT = 10;
const RETRY_DELAYS_MS = [30_000, 120_000, 600_000];
const CHANNEL_BLOCKED_DELAY_MS = 10 * 60 * 1000;

export type BusinessConfigSource = {
  load(channelId: string): Promise<Pick<PromptInput, "business" | "workflows">>;
};

type Dependencies = {
  transactions: TransactionRunner;
  provider: WhatsappProvider;
  businessConfig: BusinessConfigSource;
  generate: Generate;
  encryptionKey: string;
};

export class ReplyWorkerService {
  private readonly assistant = new AssistantReplyService();

  constructor(private readonly deps: Dependencies) {}

  async processDue(now = new Date()) {
    const claimed = await this.deps.transactions.run(({ replyQueue }) =>
      replyQueue.claimDue({ now, leaseMs: LEASE_MS, limit: CLAIM_LIMIT }),
    );
    for (const conversation of claimed) {
      await this.process(conversation, now);
    }
    return claimed.length;
  }

  private async process(conversation: ClaimedConversation, now: Date) {
    const group = await this.deps.transactions.run(({ replyQueue }) =>
      replyQueue.unansweredCustomerMessages(conversation.id),
    );
    if (group.length === 0) return this.release(conversation);
    if (await this.recoverInterruptedSend(conversation, group, now)) return;
    if (conversation.contact.humanTakeoverAt) return this.skipForHuman(conversation, group, now);

    let reply: string;
    try {
      reply = await this.writeReply(conversation, group);
    } catch (error) {
      return this.retryLater(conversation, group, error, now);
    }

    try {
      await this.sendAndSave(conversation, group, reply, now);
    } catch (error) {
      if (error instanceof SendFailedError) return this.handleSendFailure(conversation, group, error, now);
      return this.retryLater(conversation, group, error, now);
    }
  }

  private async recoverInterruptedSend(conversation: ClaimedConversation, group: GroupMessage[], now: Date) {
    const pending = await this.deps.transactions.run(({ outbox }) => outbox.pendingIds(conversation.id));
    if (pending.length === 0) return false;

    console.error(`Conversation ${conversation.id} has a reply with unknown send outcome. Check it by hand.`);
    await this.deps.transactions.run(async ({ outbox, replyQueue }) => {
      await outbox.markUnconfirmed(pending);
      await replyQueue.markAnswered(ids(group), now);
      await replyQueue.release(conversation.id, conversation.lease);
    });
    return true;
  }

  private async sendAndSave(conversation: ClaimedConversation, group: GroupMessage[], reply: string, now: Date) {
    const { transactions, provider, encryptionKey } = this.deps;
    const { channel, contact } = conversation;
    const withToken = await transactions.run(({ channels }) =>
      channels.findWithToken(encryptionKey, { provider: channel.provider, externalId: channel.externalId }),
    );
    if (!withToken) throw new Error("The channel no longer exists");

    const pendingId = await transactions.run(({ outbox }) =>
      outbox.insertPending({
        conversationId: conversation.id,
        fromPhone: channel.phoneNumber,
        toPhone: contact.phone,
        body: reply,
      }),
    );

    let externalId: string;
    try {
      ({ externalId } = await provider.sendText({
        phoneNumberId: channel.externalId,
        token: withToken.providerToken,
        to: contact.phone ?? contact.customerId,
        body: reply,
      }));
    } catch (error) {
      if (error instanceof SendOutcomeUnknownError) return this.keepUnconfirmed(conversation, group, pendingId, error, now);
      await transactions.run(({ outbox }) => outbox.delete(pendingId));
      throw error;
    }

    await transactions.run(async ({ outbox, replyQueue }) => {
      await outbox.markSent(pendingId, externalId);
      await replyQueue.markAnswered(ids(group), now);
      await replyQueue.release(conversation.id, conversation.lease);
    });
  }

  private async keepUnconfirmed(
    conversation: ClaimedConversation,
    group: GroupMessage[],
    pendingId: string,
    error: unknown,
    now: Date,
  ) {
    console.error(`Send outcome unknown for conversation ${conversation.id}, no resend: ${describe(error)}`);
    await this.deps.transactions.run(async ({ outbox, replyQueue }) => {
      await outbox.markUnconfirmed([pendingId]);
      await replyQueue.markAnswered(ids(group), now);
      await replyQueue.release(conversation.id, conversation.lease);
    });
  }

  private async handleSendFailure(conversation: ClaimedConversation, group: GroupMessage[], error: SendFailedError, now: Date) {
    const { kind, action, retryAfterMs } = error.classification;
    if (action === "fail") return this.giveUp(conversation, group, error, now, error.code);
    if (action === "hold") {
      console.error(`Channel of conversation ${conversation.id} cannot send (${kind}, ${error.code}): ${describe(error)}`);
      return this.deps.transactions.run(({ replyQueue }) =>
        replyQueue.reschedule(conversation.id, conversation.lease, new Date(now.getTime() + CHANNEL_BLOCKED_DELAY_MS)),
      );
    }
    return this.retryLater(conversation, group, error, now, retryAfterMs);
  }

  private async writeReply(conversation: ClaimedConversation, group: GroupMessage[]) {
    const { transactions, businessConfig } = this.deps;
    const upTo = group[group.length - 1]!.createdAt;
    const history = await transactions.run(({ replyQueue }) => replyQueue.history(conversation.id, upTo));
    const config = await businessConfig.load(conversation.channel.id);

    const result = await this.assistant.generateReply(
      {
        ...config,
        state: {
          workflowSlug: null,
          collectedData: conversation.collectedData,
          isFirstMessage: history.every(({ sender }) => sender === "customer"),
        },
        history: history.map(({ sender, body }) => `${sender}: ${body}`).join("\n"),
      },
      this.deps.generate,
    );
    if (!result.ok) throw new Error("The assistant gave no usable reply");
    return result.value.reply;
  }

  private release({ id, lease }: ClaimedConversation) {
    return this.deps.transactions.run(({ replyQueue }) => replyQueue.release(id, lease));
  }

  private skipForHuman(conversation: ClaimedConversation, group: GroupMessage[], now: Date) {
    return this.deps.transactions.run(async ({ replyQueue }) => {
      await replyQueue.markAnswered(ids(group), now);
      await replyQueue.release(conversation.id, conversation.lease);
    });
  }

  private async retryLater(
    conversation: ClaimedConversation,
    group: GroupMessage[],
    error: unknown,
    now: Date,
    waitMs?: number,
  ) {
    const attempts = Math.max(...group.map((message) => message.attempts)) + 1;
    const delay = RETRY_DELAYS_MS[attempts - 1];
    if (delay === undefined) return this.giveUp(conversation, group, error, now);

    console.error(`Reply attempt ${attempts} failed for conversation ${conversation.id}: ${describe(error)}`);
    await this.deps.transactions.run(async ({ replyQueue }) => {
      await replyQueue.recordAttempt(ids(group), attempts);
      await replyQueue.reschedule(conversation.id, conversation.lease, new Date(now.getTime() + (waitMs ?? delay)));
    });
  }

  private async giveUp(
    conversation: ClaimedConversation,
    group: GroupMessage[],
    error: unknown,
    now: Date,
    errorCode: string | null = error instanceof SendFailedError ? error.code : null,
  ) {
    console.error(`Reply failed for conversation ${conversation.id}, no more attempts: ${describe(error)}`);
    await this.deps.transactions.run(async ({ replyQueue }) => {
      await replyQueue.markFailed(ids(group), now, errorCode);
      await replyQueue.release(conversation.id, conversation.lease);
    });
  }
}

const ids = (group: GroupMessage[]) => group.map(({ id }) => id);
const describe = (error: unknown) => (error instanceof Error ? error.message : "unknown error");
