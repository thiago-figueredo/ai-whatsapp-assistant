import type { TransactionRunner } from "../db/repositories/transaction-runner";
import type { WhatsappStatusEvent } from "../src/whatsapp/provider";
import { classifySendError } from "../src/whatsapp/send-error";

export class MessageStatusService {
  constructor(private readonly transactions: TransactionRunner) {}

  async processStatuses(statuses: WhatsappStatusEvent[], now = new Date()) {
    let applied = 0;
    for (const status of statuses) {
      const wasApplied = await this.transactions.run(({ outbox }) => outbox.applyStatus({ ...status, at: now }));
      if (!wasApplied) continue;
      applied++;
      if (status.status === "failed") this.logFailure(status);
    }
    return applied;
  }

  private logFailure({ externalId, errorCode }: WhatsappStatusEvent) {
    const { kind } = classifySendError({ metaCode: errorCode === null ? undefined : Number(errorCode) });
    console.error(`Message ${externalId} failed after the send (${kind}, ${errorCode ?? "no code"})`);
  }
}
