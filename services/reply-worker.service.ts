import type {
  ClaimedConversation,
  GroupMessage,
} from "../db/repositories/reply-queue.repository";
import type { UnitOfWork } from "../db/repositories/unit-of-work";
import type { PromptInput } from "../prompts/generic-ai-assistant.prompt";
import {
  SendOutcomeUnknownError,
  type WhatsappProvider,
} from "../src/whatsapp/provider";
import {
  AIAssistantReplyService,
  type Generate,
} from "./ai-assistant-reply.service";

const LEASE_MS = 5 * 60 * 1000;
const CLAIM_LIMIT = 10;
const RETRY_DELAYS_MS = [30_000, 120_000, 600_000];

export type BusinessConfigSource = {
  load(channelId: string): Promise<Pick<PromptInput, "business" | "workflows">>;
};

class SentButNotSavedError extends Error {
  constructor(externalId: string, cause: unknown) {
    super(`Message ${externalId} was sent but not saved: ${describe(cause)}`);
  }
}

type Dependencies = {
  unitOfWork: UnitOfWork;
  provider: WhatsappProvider;
  businessConfig: BusinessConfigSource;
  generate: Generate;
  encryptionKey: string;
};

export class ReplyWorkerService {
  private readonly aiAssistant = new AIAssistantReplyService();

  constructor(private readonly deps: Dependencies) {}

  async processDue(now?: Date) {
    const clock = () => now ?? new Date();
    let processed = 0;
    while (processed < CLAIM_LIMIT) {
      const conversation = await this.claimNext(clock());
      if (!conversation) break;
      await this.process(conversation, clock());
      processed++;
    }
    return processed;
  }

  // One claim at a time, so a lease never runs out while its conversation waits behind others.
  private async claimNext(now: Date) {
    const [claimed] = await this.deps.unitOfWork.run(({ replyQueue }) =>
      replyQueue.claimDueConversations({ now, leaseMs: LEASE_MS, limit: 1 }),
    );
    return claimed;
  }

  private async process(conversation: ClaimedConversation, now: Date) {
    const group = await this.deps.unitOfWork.run(({ replyQueue }) =>
      replyQueue.unansweredCustomerMessages(conversation.id),
    );
    if (group.length === 0) return this.release(conversation);
    if (conversation.contact.humanTakeoverAt)
      return this.closeGroup(conversation, group, now);

    let reply: string;
    try {
      reply = await this.writeReply(conversation, group);
    } catch (error) {
      return this.retryLater(conversation, group, error, now);
    }

    try {
      await this.sendAndSave(conversation, group, reply, now);
    } catch (error) {
      if (error instanceof SentButNotSavedError)
        return this.stopAfterSend(conversation, group, error, now);
      if (error instanceof SendOutcomeUnknownError)
        return this.giveUp(conversation, group, error, now);
      return this.retryLater(conversation, group, error, now);
    }
  }

  // The contact row stays locked from the send to the commit of the bot message.
  // An echo of this reply waits on the same lock, so it finds the bot message and is not read as a team reply.
  private async sendAndSave(
    conversation: ClaimedConversation,
    group: GroupMessage[],
    reply: string,
    now: Date,
  ) {
    const { unitOfWork, provider, encryptionKey } = this.deps;
    const { channel, contact } = conversation;
    const withToken = await unitOfWork.run(({ channels }) =>
      channels.findWithToken(encryptionKey, {
        provider: channel.provider,
        externalId: channel.externalId,
      }),
    );
    if (!withToken) throw new Error("The channel no longer exists");

    let sentId: string | undefined;
    try {
      await unitOfWork.run(async ({ contacts, messages, replyQueue }) => {
        await contacts.findForUpdate({
          channelId: channel.id,
          customerId: contact.customerId,
        });
        const { externalId } = await provider.sendText({
          phoneNumberId: channel.externalId,
          token: withToken.providerToken,
          to: contact.phone ?? contact.customerId,
          body: reply,
        });
        sentId = externalId;
        await messages.insert({
          conversationId: conversation.id,
          externalId,
          sender: "bot",
          fromPhone: channel.phoneNumber,
          toPhone: contact.phone,
          body: reply,
        });
        await replyQueue.markMessagesAnswered(ids(group), now);
        await replyQueue.releaseConversation(conversation.id, conversation.lease);
      });
    } catch (error) {
      if (sentId === undefined) throw error;
      throw new SentButNotSavedError(sentId, error);
    }
  }

  private async writeReply(
    conversation: ClaimedConversation,
    group: GroupMessage[],
  ) {
    const { unitOfWork, businessConfig } = this.deps;
    const upTo = group[group.length - 1]!.createdAt;
    const history = await unitOfWork.run(({ replyQueue }) =>
      replyQueue.history(conversation.id, upTo),
    );
    const config = await businessConfig.load(conversation.channel.id);

    const result = await this.aiAssistant.generateReply(
      {
        ...config,
        state: {
          workflowSlug: null,
          collectedData: conversation.collectedData,
          isFirstMessage: history.every(({ sender }) => sender === "customer"),
        },
        history: history
          .map(({ sender, body }) => `${sender}: ${body}`)
          .join("\n"),
      },
      this.deps.generate,
    );
    if (!result.ok) throw new Error("The AI assistant gave no usable reply");
    return result.value.reply;
  }

  private release({ id, lease }: ClaimedConversation) {
    return this.deps.unitOfWork.run(({ replyQueue }) =>
      replyQueue.releaseConversation(id, lease),
    );
  }

  private stopAfterSend(
    conversation: ClaimedConversation,
    group: GroupMessage[],
    error: SentButNotSavedError,
    now: Date,
  ) {
    console.error(`No resend for conversation ${conversation.id}. ${error.message}`);
    return this.closeGroup(conversation, group, now);
  }

  private closeGroup(
    conversation: ClaimedConversation,
    group: GroupMessage[],
    now: Date,
  ) {
    return this.deps.unitOfWork.run(async ({ replyQueue }) => {
      await replyQueue.markMessagesAnswered(ids(group), now);
      await replyQueue.releaseConversation(conversation.id, conversation.lease);
    });
  }

  private async retryLater(
    conversation: ClaimedConversation,
    group: GroupMessage[],
    error: unknown,
    now: Date,
  ) {
    const attempts = Math.max(...group.map((message) => message.attempts)) + 1;
    const delay = RETRY_DELAYS_MS[attempts - 1];
    if (delay === undefined)
      return this.giveUp(conversation, group, error, now);

    console.error(
      `Reply attempt ${attempts} failed for conversation ${conversation.id}: ${describe(error)}`,
    );
    await this.deps.unitOfWork.run(async ({ replyQueue }) => {
      await replyQueue.recordDeliverMessageAttempt(ids(group), attempts);
      await replyQueue.rescheduleConversation(
        conversation.id,
        conversation.lease,
        new Date(now.getTime() + delay),
      );
    });
  }

  private async giveUp(
    conversation: ClaimedConversation,
    group: GroupMessage[],
    error: unknown,
    now: Date,
  ) {
    console.error(
      `Reply failed for conversation ${conversation.id}, no more attempts: ${describe(error)}`,
    );
    await this.deps.unitOfWork.run(async ({ replyQueue }) => {
      await replyQueue.markMessagesFailed(ids(group), now);
      await replyQueue.releaseConversation(conversation.id, conversation.lease);
    });
  }
}

const ids = (group: GroupMessage[]) => group.map(({ id }) => id);
const describe = (error: unknown) =>
  error instanceof Error ? error.message : "unknown error";
