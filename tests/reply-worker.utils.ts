import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { BusinessConfigRepository } from "../db/repositories/business-config.repository";
import { ChannelRepository } from "../db/repositories/channel.repository";
import { UnitOfWork } from "../db/repositories/unit-of-work";
import { contacts, conversations, messages } from "../db/schema";
import type { Generate } from "../services/ai-assistant-reply.service";
import { BusinessConfigService } from "../services/business-config.service";
import { InboundMessageService } from "../services/inbound-message.service";
import { ReplyWorkerService } from "../services/reply-worker.service";
import { DatafyProvider } from "../src/whatsapp/datafy.provider";
import { KEY } from "./channels.utils";
import { buildNewChannel, createBusiness, createContact, createConversation, createMessage } from "./factories";
import { buildWhatsappEvent } from "./inbound-message.utils";
import { SECRET } from "./webhook.utils";

export const NOW = new Date("2026-12-15T12:00:00Z");
export const SECOND_MS = 1000;

export const MODEL_OUTPUT = {
  primary_intent: "question",
  intents: ["question"],
  workflow: null,
  collected_data: [],
  needs_human: false,
  reply: "We open at 9.",
  confidence: "high",
};

type FakeGemini = {
  calls: Parameters<Generate>[0][];
  output: unknown;
  error: Error | undefined;
  during: (() => Promise<void>) | undefined;
  generate: Generate;
};

export function createFakeGemini() {
  const calls: Parameters<Generate>[0][] = [];
  const fake: FakeGemini = {
    calls,
    output: MODEL_OUTPUT,
    error: undefined,
    during: undefined,
    generate: async (args) => {
      calls.push(args);
      await fake.during?.();
      if (fake.error) throw fake.error;
      return fake.output;
    },
  };
  return fake;
}

export function buildWorker(
  db: Db,
  props: { baseUrl: string; generate: Generate; provider?: DatafyProvider },
) {
  return new ReplyWorkerService({
    unitOfWork: new UnitOfWork(db),
    provider: props.provider ?? new DatafyProvider({ baseUrl: props.baseUrl, webhookSecret: SECRET }),
    businessConfig: new BusinessConfigService(new BusinessConfigRepository(db)),
    generate: props.generate,
    encryptionKey: KEY,
  });
}

export async function createDueConversation(
  db: Db,
  props: {
    bodies?: string[];
    processAt?: Date | null;
    humanTakeoverAt?: Date;
    business?: Parameters<typeof createBusiness>[1];
  } = {},
) {
  const business = await createBusiness(db, props.business);
  const channelProps = buildNewChannel({ businessId: business.id });
  await new ChannelRepository(db).insert(KEY, channelProps);
  const channel = await new ChannelRepository(db).findWithToken(KEY, channelProps);
  const contact = await createContact(db, {
    channelId: channel!.id,
    phone: "5599",
    humanTakeoverAt: props.humanTakeoverAt,
  });
  const processAt = props.processAt === undefined ? new Date(NOW.getTime() - SECOND_MS) : props.processAt;
  const conversation = await createConversation(db, { contactId: contact.id, processAt });
  const customerMessages = [];
  for (const body of props.bodies ?? ["hi"]) {
    customerMessages.push(await createMessage(db, { conversationId: conversation.id, body }));
  }
  return { business, channel: channel!, contact, conversation, customerMessages };
}

export const messagesOf = (db: Db, conversationId: string) =>
  db.select().from(messages).where(eq(messages.conversationId, conversationId)).orderBy(messages.createdAt);

export async function conversationRow(db: Db, id: string) {
  const [row] = await db.select().from(conversations).where(eq(conversations.id, id));
  return row!;
}

export async function setHumanTakeover(db: Db, contactId: string, at: Date) {
  await db.update(contacts).set({ humanTakeoverAt: at }).where(eq(contacts.id, contactId));
}

export function crashDuringSend(db: Db, props: { baseUrl: string; generate: Generate }) {
  const provider = new DatafyProvider({ baseUrl: props.baseUrl, webhookSecret: SECRET });
  return new Promise<void>((crashed) => {
    provider.sendText = () => {
      crashed();
      return new Promise<never>(() => {});
    };
    void buildWorker(db, { ...props, provider }).processDue(NOW);
  });
}

export function receiveCustomerMessage(
  db: Db,
  { channel, contact }: Awaited<ReturnType<typeof createDueConversation>>,
  body: string,
) {
  const event = buildWhatsappEvent({
    channelExternalId: channel.externalId,
    customerId: contact.customerId,
    body,
  });
  return new InboundMessageService(new UnitOfWork(db)).saveEvent(event, NOW);
}

export function sendDuringModelCalls(
  db: Db,
  due: Awaited<ReturnType<typeof createDueConversation>>,
  gemini: ReturnType<typeof createFakeGemini>,
  bodies: string[],
) {
  const pending = [...bodies];
  gemini.during = async () => {
    const body = pending.shift();
    if (body) await receiveCustomerMessage(db, due, body);
  };
}

export function receiveTeamMessage(
  db: Db,
  { channel, contact }: Awaited<ReturnType<typeof createDueConversation>>,
  body: string,
) {
  const event = buildWhatsappEvent({
    channelExternalId: channel.externalId,
    customerId: contact.customerId,
    toPhone: contact.phone,
    sender: "team",
    body,
  });
  return new InboundMessageService(new UnitOfWork(db)).saveEvent(event, NOW);
}

export const unscheduleAllConversations = (db: Db) => db.update(conversations).set({ processAt: null });

export async function contactRow(db: Db, id: string) {
  const [row] = await db.select().from(contacts).where(eq(contacts.id, id));
  return row!;
}

export async function setConversationIntake(
  db: Db,
  id: string,
  intake: { workflowId: string; collectedData: Record<string, string> },
) {
  await db.update(conversations).set(intake).where(eq(conversations.id, id));
}
