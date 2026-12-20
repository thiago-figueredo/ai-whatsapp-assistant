import type { UnitOfWork } from "../db/repositories/unit-of-work";
import type { WhatsappEvent } from "../src/whatsapp/provider";
import { logger } from "../lib/logger";
import { inSpan, tagConversation } from "../lib/telemetry";
import { errorFields } from "../utils/error.utils";

const PROVIDER = "datafy";
const CONVERSATION_IDLE_LIMIT_MS = 24 * 60 * 60 * 1000;
const REPLY_DELAY_MS = 10_000;

export type SaveResult = "saved" | "duplicate" | "unknown_channel" | "not_allowed";

const NOT_SAVED_REASONS: Partial<Record<SaveResult, string>> = {
  duplicate: "a message with this id is already saved",
  unknown_channel: "no channel has this phone number id",
  not_allowed: "the customer phone is not in ALLOWED_PHONES",
};

export class InboundMessageService {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly allowedPhones: string[] = [],
  ) {}

  async processEvents(events: WhatsappEvent[], now = new Date()) {
    let saved = 0;
    for (const event of events) {
      const result = await inSpan("inbound-message", () => this.saveAndLog(event, now));
      if (result === "saved") saved++;
      if (result === "unknown_channel") {
        logger.error(
          `No channel for phone number id ${event.channelExternalId}. Set channels.external_id to this value.`,
        );
      }
    }
    return saved;
  }

  private async saveAndLog(event: WhatsappEvent, now: Date) {
    const { sender, channelExternalId, externalId } = event;
    logger.info({ sender, channelExternalId, externalId }, "Inbound message received");
    const result = await this.saveEvent(event, now).catch((error: unknown) => {
      logger.error({ ...errorFields(error), externalId }, "Inbound message failed");
      throw error;
    });
    logger.info(
      {
        result,
        sender,
        externalId,
        reason: NOT_SAVED_REASONS[result],
        ...(result === "not_allowed" && {
          customerPhone: customerPhoneOf(event),
          allowedPhones: this.allowedPhones,
        }),
      },
      `Inbound message ${result}`,
    );
    return result;
  }

  saveEvent(event: WhatsappEvent, now = new Date()): Promise<SaveResult> {
    const isTeam = event.sender === "team";
    const customerPhone = customerPhoneOf(event);
    if (!this.isAllowed(customerPhone)) return Promise.resolve("not_allowed");

    return this.unitOfWork.run(async ({ channels, contacts, conversations, messages }) => {
      const channelId = await channels.findId({
        provider: PROVIDER,
        externalId: event.channelExternalId,
      });
      if (!channelId) return "unknown_channel";

      const key = { channelId, customerId: event.customerId };
      await contacts.createIfMissing({ ...key, phone: customerPhone });
      // The row lock makes two messages of one customer run one after the other.
      const contact = await contacts.findForUpdate(key);

      logger.info({ channelId, contactId: contact!.id }, "Contact loaded");

      // The bot saves its own messages first, so its echo ends here.
      if (await messages.existsForContact(contact!.id, event.externalId)) return "duplicate";

      const latest = await conversations.findLatest(contact!.id);
      const isCurrent =
        latest !== undefined && now.getTime() - latest.lastMessageAt.getTime() <= CONVERSATION_IDLE_LIMIT_MS;
      const conversationId = isCurrent ? latest.id : await conversations.create(contact!.id, now);

      tagConversation(conversationId);
      logger.info(isCurrent ? "Conversation reused" : "Conversation created");
      await messages.insert({
        conversationId,
        externalId: event.externalId,
        sender: event.sender,
        fromPhone: event.fromPhone,
        toPhone: event.toPhone,
        body: event.body,
      });
      logger.info("Message stored");

      if (isTeam) {
        await contacts.startHumanTakeover(contact!.id, now);
        logger.info("Human takeover started");
        return "saved";
      }

      const processAt = new Date(now.getTime() + REPLY_DELAY_MS);
      await conversations.scheduleReply(conversationId, { lastMessageAt: now, processAt });
      logger.info({ processAt }, "Reply scheduled");
      return "saved";
    });
  }

  private isAllowed(phone: string | null) {
    return this.allowedPhones.length === 0 || (phone !== null && this.allowedPhones.includes(phone));
  }
}

const customerPhoneOf = ({ sender, toPhone, fromPhone }: WhatsappEvent) => (sender === "team" ? toPhone : fromPhone);
