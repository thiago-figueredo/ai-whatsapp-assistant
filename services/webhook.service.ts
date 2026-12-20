import type { WhatsappEvent, WhatsappStatusEvent } from "../src/whatsapp/provider";
import type { InboundMessageService } from "./inbound-message.service";
import type { MessageStatusService } from "./message-status.service";
import { logger } from "../lib/logger";

export class WebhookService {
  constructor(
    private readonly inboundMessages: InboundMessageService,
    private readonly messageStatuses: MessageStatusService,
  ) {}

  async process({ events, statuses }: { events: WhatsappEvent[]; statuses: WhatsappStatusEvent[] }) {
    logger.info(
      { event: "webhook.parsed", messages: events.length, statuses: statuses.length },
      "Webhook parsed",
    );
    const received = await this.inboundMessages.processEvents(events);
    const statusesApplied = await this.messageStatuses.processStatuses(statuses);
    logger.info({ event: "webhook.processed", saved: received, statusesApplied }, "Webhook processed");
    return received;
  }
}
