import type {
  ClaimedConversation,
  GroupMessage,
} from "../db/repositories/reply-queue.repository";
import type { UnitOfWork } from "../db/repositories/unit-of-work";
import type { WhatsappProvider } from "../src/whatsapp/provider";
import { SendFailedError } from "../src/whatsapp/send-error";
import {
  AIAssistantReplyService,
  type Generate,
  type ReplyInput,
} from "./ai-assistant-reply.service";
import type { BusinessConfigService } from "./business-config.service";
import { logger } from "../lib/logger";
import { inSpan, tagConversation } from "../lib/telemetry";
import { traceReply } from "../lib/tracing";
import { errorFields } from "../utils/error.utils";

const LEASE_MS = 5 * 60 * 1000;
const CLAIM_LIMIT = 10;
const RETRY_DELAYS_MS = [30_000, 120_000, 600_000];
const CHANNEL_BLOCKED_DELAY_MS = 10 * 60 * 1000;

type Reply = { body: string; options: string[] };
type PendingReply = Reply & { id: string; token: string };

type Dependencies = {
  unitOfWork: UnitOfWork;
  provider: WhatsappProvider;
  businessConfig: Pick<BusinessConfigService, "loadForChannel">;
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
      await inSpan("reply-job", () => {
        tagConversation(conversation.id);
        logger.info({ channelId: conversation.channel.id }, "Conversation claimed");
        return this.process(conversation, clock()).catch((error: unknown) => {
          logger.error(
            { ...errorFields(error), conversationId: conversation.id },
            "Reply job crashed, it runs again after the lease",
          );
          throw error;
        });
      });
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
    await this.recoverInterruptedSend(conversation);
    const group = await this.deps.unitOfWork.run(({ replyQueue }) =>
      replyQueue.unansweredCustomerMessages(conversation.id),
    );
    if (group.length === 0) {
      logger.info("Reply job skipped: no unanswered messages");
      return this.release(conversation);
    }
    if (conversation.contact.humanTakeoverAt) {
      logger.info("Reply skipped: a person has the conversation");
      return this.closeGroup(conversation, group, now);
    }
    logger.info({ messages: group.length }, "Reply job started");

    let reply: Reply;
    try {
      reply = await this.writeReply(conversation, group);
      logger.info("Reply generated");
    } catch (error) {
      return this.retryLater(conversation, group, error, now);
    }

    let pending: PendingReply;
    try {
      pending = await this.savePendingReply(conversation, group, reply, now);
    } catch (error) {
      return this.retryLater(conversation, group, error, now);
    }

    logger.info({ messageId: pending.id }, "Reply saved as pending");

    await this.deliver(conversation, group, pending, now);
  }

  private async recoverInterruptedSend({ id }: ClaimedConversation) {
    const pending = await this.deps.unitOfWork.run(({ outbox }) =>
      outbox.pendingIds(id),
    );
    if (pending.length === 0) return;

    logger.error(
      `Conversation ${id} has a reply with unknown send outcome. Check it by hand.`,
    );
    await this.deps.unitOfWork.run(({ outbox }) =>
      outbox.markUnconfirmed(pending),
    );
  }

  // The group is answered together with the pending row, so a crash during the send cannot answer it twice
  // and the recovery does not have to guess which messages the reply covered.
  private async savePendingReply(
    conversation: ClaimedConversation,
    group: GroupMessage[],
    { body, options }: Reply,
    now: Date,
  ): Promise<PendingReply> {
    const { unitOfWork, encryptionKey } = this.deps;
    const { channel, contact } = conversation;
    const withToken = await unitOfWork.run(({ channels }) =>
      channels.findWithToken(encryptionKey, {
        provider: channel.provider,
        externalId: channel.externalId,
      }),
    );
    if (!withToken) throw new Error("The channel no longer exists");

    const id = await unitOfWork.run(async ({ outbox, replyQueue }) => {
      await replyQueue.markMessagesAnswered(ids(group), now);
      return outbox.insertPending({
        conversationId: conversation.id,
        fromPhone: channel.phoneNumber,
        toPhone: contact.phone,
        body,
      });
    });
    return { id, token: withToken.providerToken, body, options };
  }

  private async deliver(
    conversation: ClaimedConversation,
    group: GroupMessage[],
    pending: PendingReply,
    now: Date,
  ) {
    const { unitOfWork, provider } = this.deps;
    const { channel, contact } = conversation;

    let externalId: string;
    logger.info({ messageId: pending.id }, "Sending reply to WhatsApp");
    try {
      ({ externalId } = await inSpan(
        "whatsapp.send",
        () =>
          provider.sendText({
            phoneNumberId: channel.externalId,
            token: pending.token,
            to: contact.phone ?? contact.customerId,
            body: pending.body,
            options: pending.options,
          }),
        { messageId: pending.id },
      ));
    } catch (error) {
      if (!provesNotSent(error))
        return this.keepUnconfirmed(conversation, pending.id, describe(error));
      await unitOfWork.run(async ({ outbox, replyQueue }) => {
        await outbox.delete(pending.id);
        await replyQueue.markMessagesUnanswered(ids(group));
      });
      return this.handleSendFailure(conversation, group, error, now);
    }
    logger.info({ messageId: pending.id, externalId }, "WhatsApp accepted the reply");

    try {
      await unitOfWork.run(async ({ outbox, replyQueue }) => {
        await outbox.markSent(pending.id, externalId);
        await replyQueue.releaseConversation(
          conversation.id,
          conversation.lease,
        );
      });
    } catch (error) {
      const reason = `Reply ${pending.id} was sent but not saved: ${describe(error)}`;
      return this.keepUnconfirmed(conversation, pending.id, reason);
    }
    logger.info({ messageId: pending.id }, "Reply sent");
  }

  private async keepUnconfirmed(
    conversation: ClaimedConversation,
    pendingId: string,
    reason: string,
  ) {
    logger.error(`No resend for conversation ${conversation.id}. ${reason}`);
    await this.deps.unitOfWork.run(async ({ outbox, replyQueue }) => {
      await outbox.markUnconfirmed([pendingId]);
      await replyQueue.releaseConversation(conversation.id, conversation.lease);
    });
  }

  private async handleSendFailure(
    conversation: ClaimedConversation,
    group: GroupMessage[],
    error: SendFailedError,
    now: Date,
  ) {
    const { kind, action, retryAfterMs } = error.classification;
    if (action === "fail")
      return this.giveUp(conversation, group, error, now, error.code);
    if (action === "hold") {
      logger.error(
        failureFields(error),
        `Channel of conversation ${conversation.id} cannot send (${kind}, ${error.code}): ${describe(error)}`,
      );
      const processAt = new Date(now.getTime() + CHANNEL_BLOCKED_DELAY_MS);
      logger.info({ processAt }, "Reply rescheduled");
      return this.deps.unitOfWork.run(({ replyQueue }) =>
        replyQueue.rescheduleConversation(
          conversation.id,
          conversation.lease,
          processAt,
        ),
      );
    }
    return this.retryLater(conversation, group, error, now, retryAfterMs);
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
    const config = await businessConfig.loadForChannel(conversation.channel.id);
    if (!config.ok) throw new Error("The business config is invalid");
    logger.info(
      { history: history.length, workflows: config.value.workflows.length },
      "Business config loaded",
    );

    const input: ReplyInput = {
      ...config.value,
      state: {
        workflowSlug: null,
        collectedData: conversation.collectedData,
        isFirstMessage: history.every(({ sender }) => sender === "customer"),
      },
      history: history.map(({ sender, body }) => ({
        role: sender === "customer" ? "user" : "assistant",
        content: body,
      })),
    };
    const result = await traceReply(conversation.id, () =>
      this.aiAssistant.generateReply(input, this.deps.generate),
    );
    if (!result.ok) throw new Error(`The AI assistant gave no usable reply: ${result.reason}`);
    return { body: result.value.reply, options: result.value.options };
  }

  private release({ id, lease }: ClaimedConversation) {
    return this.deps.unitOfWork.run(({ replyQueue }) =>
      replyQueue.releaseConversation(id, lease),
    );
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
    waitMs?: number,
  ) {
    const attempts = Math.max(...group.map((message) => message.attempts)) + 1;
    const delay = RETRY_DELAYS_MS[attempts - 1];
    if (delay === undefined)
      return this.giveUp(conversation, group, error, now);

    logger.error(
      { ...failureFields(error), attempts },
      `Reply attempt ${attempts} failed for conversation ${conversation.id}: ${describe(error)}`,
    );
    const processAt = new Date(now.getTime() + (waitMs ?? delay));
    await this.deps.unitOfWork.run(async ({ replyQueue }) => {
      await replyQueue.recordDeliverMessageAttempt(ids(group), attempts);
      await replyQueue.rescheduleConversation(
        conversation.id,
        conversation.lease,
        processAt,
      );
    });
    logger.info({ attempts, processAt }, "Reply rescheduled");
  }

  private async giveUp(
    conversation: ClaimedConversation,
    group: GroupMessage[],
    error: unknown,
    now: Date,
    errorCode: string | null = error instanceof SendFailedError
      ? error.code
      : null,
  ) {
    logger.error(
      failureFields(error),
      `Reply failed for conversation ${conversation.id}, no more attempts: ${describe(error)}`,
    );
    await this.deps.unitOfWork.run(async ({ replyQueue }) => {
      await replyQueue.markMessagesFailed(ids(group), now, errorCode);
      await replyQueue.releaseConversation(conversation.id, conversation.lease);
    });
  }
}

const provesNotSent = (error: unknown): error is SendFailedError =>
  error instanceof SendFailedError &&
  error.classification.action !== "reconcile";
const ids = (group: GroupMessage[]) => group.map(({ id }) => id);
const describe = (error: unknown) => errorFields(error).errorMessage;
const failureFields = (error: unknown) => ({
  ...errorFields(error),
  ...(error instanceof SendFailedError && { sendError: error.classification, sendErrorCode: error.code }),
});
