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
import { inSpan, tagConversation, withLogFields } from "../lib/telemetry";
import { traceReply } from "../lib/tracing";
import { errorFields } from "../utils/error.utils";

const MAX_DISCARDED_DRAFTS = 2;
const LEASE_MS = 5 * 60 * 1000;
const CLAIM_LIMIT = 10;
const RETRY_DELAYS_MS = [30_000, 120_000, 600_000];
const CHANNEL_BLOCKED_DELAY_MS = 10 * 60 * 1000;

type IntakeRecord = { workflowId: string; collectedData: Record<string, string> };
type Reply = { body: string; options: string[]; intake?: IntakeRecord; handsOver: boolean };
type PendingReply = Reply & { id: string; token: string };
type Draft =
  | { outcome: "pending"; reply: PendingReply; newMessages: number }
  | { outcome: "outdated"; newMessages: number }
  | { outcome: "taken_over" };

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
      const { channel, contact } = conversation;
      const job = {
        channelId: channel.id,
        customerPhone: contact.phone,
      };
      await inSpan("reply-job", () =>
        withLogFields(job, () => {
          tagConversation(conversation.id);
          logger.info({ event: "job.claimed" }, "Conversation claimed");
          return this.process(conversation, clock()).catch((error: unknown) => {
            logger.error(
              { event: "job.crashed", ...errorFields(error), conversationId: conversation.id },
              "Reply job crashed, it runs again after the lease",
            );
            throw error;
          });
        }),
      );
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
      logger.info(
        { event: "job.skipped", reason: "no unanswered messages" },
        "Reply job skipped: no unanswered messages",
      );
      return this.release(conversation);
    }

    const fields = {
      inboundWaMessageIds: group.map(({ externalId }) => externalId),
      attempt: attemptOf(group),
    };
    return withLogFields(fields, () => this.answer(conversation, group, now));
  }

  private async answer(conversation: ClaimedConversation, group: GroupMessage[], now: Date) {
    if (conversation.contact.humanTakeoverAt) {
      logger.info(
        { event: "job.skipped", reason: "a person has the conversation" },
        "Reply skipped: a person has the conversation",
      );
      return this.closeGroup(conversation, group, now);
    }
    const waitedMs = now.getTime() - group[0]!.createdAt.getTime();
    logger.info({ event: "job.started", messages: group.length, waitedMs }, "Reply job started");

    let reply: Reply;
    try {
      reply = await this.writeReply(conversation, group);
      logger.info({ event: "reply.generated" }, "Reply generated");
    } catch (error) {
      return this.retryLater(conversation, group, error, now);
    }

    let draft: Draft;
    try {
      draft = await this.savePendingReply(conversation, group, reply, now);
    } catch (error) {
      return this.retryLater(conversation, group, error, now);
    }

    if (draft.outcome === "taken_over") {
      logger.info(
        { event: "reply.draft_discarded", reason: "a person took the conversation while the reply was written" },
        "Draft discarded, messages closed without a reply",
      );
      return;
    }
    if (draft.outcome === "outdated") {
      logger.info(
        {
          event: "reply.draft_discarded",
          reason: "the customer wrote while the reply was written",
          newMessages: draft.newMessages,
          discardedDrafts: conversation.discardedDrafts + 1,
        },
        "Draft discarded, the next reply covers the whole group",
      );
      return;
    }
    const { reply: pending, newMessages } = draft;
    logger.info(
      {
        event: "reply.draft_checked",
        newMessages,
        reason: newMessages > 0 ? "the discard limit was reached" : "no new message since the job started",
      },
      "Draft goes to the send",
    );
    logIntake(reply.intake);
    logger.info({ event: "reply.saved_pending", replyId: pending.id }, "Reply saved as pending");

    await this.deliver(conversation, group, pending, now);
  }

  private async recoverInterruptedSend({ id }: ClaimedConversation) {
    const pending = await this.deps.unitOfWork.run(({ outbox }) =>
      outbox.pendingIds(id),
    );
    if (pending.length === 0) return;

    logger.error(
      { event: "reply.recovery_unconfirmed", replyIds: pending, reason: "an earlier job stopped during the send" },
      `Conversation ${id} has a reply with unknown send outcome. Check it by hand.`,
    );
    await this.deps.unitOfWork.run(({ outbox }) =>
      outbox.markUnconfirmed(pending),
    );
  }

  // The group is answered together with the pending row, so a crash during the send cannot answer it twice
  // and the recovery does not have to guess which messages the reply covered.
  // The contact lock is the one inbound messages take, so none can arrive between the check and the save.
  private async savePendingReply(
    conversation: ClaimedConversation,
    group: GroupMessage[],
    { body, options, intake, handsOver }: Reply,
    now: Date,
  ): Promise<Draft> {
    const { unitOfWork, encryptionKey } = this.deps;
    const { id: conversationId, lease, discardedDrafts, channel, contact } = conversation;
    const withToken = await unitOfWork.run(({ channels }) =>
      channels.findWithToken(encryptionKey, {
        provider: channel.provider,
        externalId: channel.externalId,
      }),
    );
    if (!withToken) throw new Error("The channel no longer exists");

    return unitOfWork.run(async ({ contacts, conversations, outbox, replyQueue }): Promise<Draft> => {
      const current = await contacts.findForUpdate({ channelId: channel.id, customerId: contact.customerId });
      const unanswered = await replyQueue.unansweredCustomerMessages(conversationId);
      const grouped = new Set(ids(group));
      const newMessages = unanswered.filter(({ id }) => !grouped.has(id)).length;

      if (current!.humanTakeoverAt) {
        await replyQueue.markMessagesAnswered(ids(unanswered), now);
        await conversations.setDiscardedDrafts(conversationId, 0);
        await replyQueue.releaseConversation(conversationId, lease);
        return { outcome: "taken_over" };
      }
      // The new message already scheduled the next job.
      if (newMessages > 0 && discardedDrafts < MAX_DISCARDED_DRAFTS) {
        await conversations.setDiscardedDrafts(conversationId, discardedDrafts + 1);
        return { outcome: "outdated", newMessages };
      }

      await replyQueue.markMessagesAnswered(ids(group), now);
      if (intake) await replyQueue.saveIntake(conversationId, intake);
      await conversations.setDiscardedDrafts(conversationId, 0);
      const id = await outbox.insertPending({
        conversationId,
        fromPhone: channel.phoneNumber,
        toPhone: contact.phone,
        body,
      });
      return {
        outcome: "pending",
        reply: { id, token: withToken.providerToken, body, options, handsOver },
        newMessages,
      };
    });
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
    logger.info({ event: "reply.send.started", replyId: pending.id }, "Sending reply to WhatsApp");
    const startedAt = performance.now();
    let httpStatus: number | undefined;
    try {
      ({ externalId, httpStatus } = await inSpan(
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
        return this.keepUnconfirmed(conversation, pending, describe(error), now);
      await unitOfWork.run(async ({ outbox, replyQueue }) => {
        await outbox.delete(pending.id);
        await replyQueue.markMessagesUnanswered(ids(group));
      });
      return this.handleSendFailure(conversation, group, error, now);
    }
    const durationMs = Math.round(performance.now() - startedAt);
    logger.info(
      { event: "reply.send.accepted", replyId: pending.id, waMessageId: externalId, httpStatus, durationMs },
      "WhatsApp accepted the reply",
    );

    try {
      await unitOfWork.run(async ({ outbox, replyQueue, contacts }) => {
        await outbox.markSent(pending.id, externalId);
        if (pending.handsOver) await contacts.startHumanTakeover(contact.id, now);
        await replyQueue.releaseConversation(
          conversation.id,
          conversation.lease,
        );
      });
    } catch (error) {
      const reason = `Reply ${pending.id} was sent but not saved: ${describe(error)}`;
      return this.keepUnconfirmed(conversation, pending, reason, now);
    }
    logger.info({ event: "reply.sent", replyId: pending.id, waMessageId: externalId }, "Reply sent");
    if (pending.handsOver) logHandOver();
  }

  private async keepUnconfirmed(
    conversation: ClaimedConversation,
    { id: pendingId, handsOver }: PendingReply,
    reason: string,
    now: Date,
  ) {
    logger.error(
      { event: "reply.unconfirmed", replyId: pendingId, reason },
      `No resend for conversation ${conversation.id}. ${reason}`,
    );
    await this.deps.unitOfWork.run(async ({ outbox, replyQueue, contacts }) => {
      await outbox.markUnconfirmed([pendingId]);
      if (handsOver) await contacts.startHumanTakeover(conversation.contact.id, now);
      await replyQueue.releaseConversation(conversation.id, conversation.lease);
    });
    if (handsOver) logHandOver();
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
        { event: "reply.channel_blocked", reason: kind, ...failureFields(error) },
        `Channel of conversation ${conversation.id} cannot send (${kind}, ${error.code}): ${describe(error)}`,
      );
      const processAt = new Date(now.getTime() + CHANNEL_BLOCKED_DELAY_MS);
      logger.info({ event: "reply.rescheduled", processAt, reason: "the channel cannot send" }, "Reply rescheduled");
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
    logger.info({ event: "job.history_loaded", history: history.length }, "History loaded");
    const config = await businessConfig.loadForChannel(conversation.channel.id);
    if (!config.ok) throw new Error("The business config is invalid");
    logger.info(
      { event: "job.config_loaded", history: history.length, workflows: config.value.workflows.length },
      "Business config loaded",
    );

    const input: ReplyInput = {
      ...config.value,
      state: {
        workflowSlug: slugOf(config.value.workflowIds, conversation.workflowId),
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
    const { value, intake } = result;
    const workflowId = intake.workflowSlug ? config.value.workflowIds[intake.workflowSlug] : undefined;
    return {
      body: value.reply,
      options: value.options,
      intake: workflowId ? { workflowId, collectedData: intake.collectedData } : undefined,
      handsOver: intake.complete,
    };
  }

  private release({ id, lease }: ClaimedConversation) {
    logger.info({ event: "job.released", reason: "there is nothing to answer" }, "Conversation released");
    return this.deps.unitOfWork.run(({ replyQueue }) =>
      replyQueue.releaseConversation(id, lease),
    );
  }

  private closeGroup(
    conversation: ClaimedConversation,
    group: GroupMessage[],
    now: Date,
  ) {
    logger.info(
      { event: "job.group_closed", reason: "the messages need no bot reply" },
      "Messages closed without a reply",
    );
    return this.deps.unitOfWork.run(async ({ conversations, replyQueue }) => {
      await conversations.setDiscardedDrafts(conversation.id, 0);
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
    const attempts = attemptOf(group);
    const delay = RETRY_DELAYS_MS[attempts - 1];
    if (delay === undefined)
      return this.giveUp(conversation, group, error, now);

    logger.error(
      { event: "reply.attempt_failed", reason: describe(error), ...failureFields(error), attempts },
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
    logger.info(
      { event: "reply.rescheduled", attempts, processAt, reason: "the attempt failed" },
      "Reply rescheduled",
    );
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
      { event: "reply.gave_up", reason: describe(error), ...failureFields(error), errorCode },
      `Reply failed for conversation ${conversation.id}, no more attempts: ${describe(error)}`,
    );
    await this.deps.unitOfWork.run(async ({ conversations, replyQueue }) => {
      await conversations.setDiscardedDrafts(conversation.id, 0);
      await replyQueue.markMessagesFailed(ids(group), now, errorCode);
      await replyQueue.releaseConversation(conversation.id, conversation.lease);
    });
  }
}

const logIntake = (intake?: IntakeRecord) => {
  if (!intake) {
    logger.info({ event: "intake.skipped", reason: "the conversation has no workflow" }, "Intake not saved");
    return;
  }
  const collectedKeys = Object.keys(intake.collectedData);
  logger.info({ event: "intake.saved", workflowId: intake.workflowId, collectedKeys }, "Intake saved");
};
const logHandOver = () =>
  logger.info({ event: "intake.takeover_started", reason: "every intake field has a value" }, "Human takeover started");
const slugOf = (workflowIds: Record<string, string>, id: string | null) =>
  Object.keys(workflowIds).find((slug) => workflowIds[slug] === id) ?? null;
const provesNotSent = (error: unknown): error is SendFailedError =>
  error instanceof SendFailedError &&
  error.classification.action !== "reconcile";
const ids = (group: GroupMessage[]) => group.map(({ id }) => id);
const attemptOf = (group: GroupMessage[]) => Math.max(...group.map(({ attempts }) => attempts)) + 1;
const describe = (error: unknown) => errorFields(error).errorMessage;
const failureFields = (error: unknown) => ({
  ...errorFields(error),
  ...(error instanceof SendFailedError && { sendError: error.classification, sendErrorCode: error.code }),
});
