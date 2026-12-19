import type { UnitOfWork } from "../db/repositories/unit-of-work";
import type { WhatsappStatusEvent } from "../src/whatsapp/provider";
import { classifySendError } from "../src/whatsapp/send-error";
import { logger } from "../lib/logger";

export class MessageStatusService {
  constructor(private readonly unitOfWork: UnitOfWork) {}

  async processStatuses(statuses: WhatsappStatusEvent[], now = new Date()) {
    let applied = 0;
    for (const status of statuses) {
      const wasApplied = await this.unitOfWork.run(({ outbox }) => outbox.applyStatus({ ...status, at: now }));
      if (!wasApplied) continue;
      applied++;
      if (status.status === "failed") this.logFailure(status);
    }
    return applied;
  }

  private logFailure({ externalId, errorCode }: WhatsappStatusEvent) {
    const { kind } = classifySendError({ metaCode: errorCode === null ? undefined : Number(errorCode) });
    logger.error(`Message ${externalId} failed after the send (${kind}, ${errorCode ?? "no code"})`);
  }
}
