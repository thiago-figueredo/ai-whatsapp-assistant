import type { WhatsappEvent, WhatsappStatusEvent } from "../src/whatsapp/provider";
import type { InboundMessageService } from "./inbound-message.service";
import type { MessageStatusService } from "./message-status.service";

export class WebhookService {
  constructor(
    private readonly inboundMessages: InboundMessageService,
    private readonly messageStatuses: MessageStatusService,
  ) {}

  async process({ events, statuses }: { events: WhatsappEvent[]; statuses: WhatsappStatusEvent[] }) {
    const received = await this.inboundMessages.processEvents(events);
    await this.messageStatuses.processStatuses(statuses);
    return received;
  }
}
