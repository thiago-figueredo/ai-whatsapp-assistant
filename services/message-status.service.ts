import type { UnitOfWork } from "../db/repositories/unit-of-work";
import type { WhatsappStatusEvent } from "../src/whatsapp/provider";
import { classifySendError } from "../src/whatsapp/send-error";
import { logger } from "../lib/logger";
import { inSpan, tagConversation } from "../lib/telemetry";
import { errorFields } from "../utils/error.utils";

export class MessageStatusService {
  constructor(private readonly unitOfWork: UnitOfWork) {}

  async processStatuses(statuses: WhatsappStatusEvent[], now = new Date()) {
    let applied = 0;
    for (const status of statuses) {
      const changed = await inSpan("message-status", () =>
        this.applyStatus(status, now).catch((error: unknown) => {
          logger.error(
            { event: "delivery.failed", ...errorFields(error), waMessageId: status.externalId },
            "Delivery status failed",
          );
          throw error;
        }),
      );
      if (changed) applied++;
    }
    return applied;
  }

  private async applyStatus(status: WhatsappStatusEvent, now: Date) {
    const { externalId, errorCode } = status;
    const fields = { waMessageId: externalId, deliveryStatus: status.status };
    logger.info({ event: "delivery.received", ...fields, errorCode }, "Delivery status received");
    const message = await this.unitOfWork.run(({ outbox }) => outbox.applyStatus({ ...status, at: now }));
    if (!message) {
      // Either no reply of ours has this id, or it already has this status or a later one.
      const reason = "no reply has this id, or it already has this status or a later one";
      logger.info({ event: "delivery.ignored", ...fields, reason }, "Delivery status ignored");
      return false;
    }

    const { conversationId, messageId } = message;
    tagConversation(conversationId);
    logger.info({ event: "delivery.applied", ...fields, replyId: messageId }, "Delivery status applied");
    if (status.status === "failed") this.logFailure(messageId, status);
    return true;
  }

  private logFailure(messageId: string, { errorCode }: WhatsappStatusEvent) {
    const { kind } = classifySendError({ metaCode: errorCode === null ? undefined : Number(errorCode) });
    logger.error(
      { event: "delivery.send_failed", replyId: messageId, errorCode, reason: kind },
      "Reply failed after the send",
    );
  }
}
