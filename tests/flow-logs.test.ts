import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { UnitOfWork } from "../db/repositories/unit-of-work";
import { logger } from "../lib/logger";
import { InboundMessageService } from "../services/inbound-message.service";
import { createTestDb } from "./db.utils";
import { buildWhatsappEvent } from "./inbound-message.utils";
import { captureLogs, failingUnitOfWork } from "./flow-logs.utils";
import { ReplyQueueRepository } from "../db/repositories/reply-queue.repository";
import { createModelGenerate } from "./observability.utils";
import { MessageStatusService } from "../services/message-status.service";
import { WebhookService } from "../services/webhook.service";
import { buildOutputSchema } from "../schemas/ai-assistant-output.schema";
import {
  buildWorker,
  createDueConversation,
  createFakeGemini,
  NOW,
  unscheduleAllConversations,
} from "./reply-worker.utils";
import { createFakeDatafy } from "./webhook.utils";

const datafy = createFakeDatafy();
let testDb: Awaited<ReturnType<typeof createTestDb>>;
let baseUrl: string;

beforeAll(async () => {
  testDb = await createTestDb();
  baseUrl = await datafy.listen();
});
afterAll(async () => {
  datafy.close();
  await testDb.close();
});
beforeEach(async () => {
  await unscheduleAllConversations(testDb.db);
  vi.restoreAllMocks();
  vi.spyOn(logger, "error").mockImplementation(() => {});
});

const inbound = (allowedPhones: string[] = []) =>
  new InboundMessageService(new UnitOfWork(testDb.db), allowedPhones);
const statuses = () => new MessageStatusService(new UnitOfWork(testDb.db));
const receive = (
  allowedPhones: string[],
  channelExternalId: string,
  overrides: Parameters<typeof buildWhatsappEvent>[0] | object = {},
) => inbound(allowedPhones).processEvents([buildWhatsappEvent({ channelExternalId, ...overrides })]);
const work = () =>
  buildWorker(testDb.db, { baseUrl, generate: createFakeGemini().generate }).processDue(NOW);

describe("flow logs", () => {
  it("says why an inbound message was not saved", async () => {
    const logs = captureLogs();

    await receive(["5500000000000"], "unknown");

    expect(logs.fieldsOf("Inbound message not_allowed")).toMatchObject({
      result: "not_allowed",
      sender: "customer",
            allowedPhones: ["5500000000000"],
      reason: "the customer phone is not in ALLOWED_PHONES",
    });
  });

  it("says why a message of an unknown channel was not saved", async () => {
    const logs = captureLogs();

    await receive([], "unknown");

    expect(logs.fieldsOf("Inbound message unknown_channel")).toMatchObject({
      reason: "no channel has this phone number id",
    });
  });

  it("says which inbound message failed and why", async () => {
    const service = new InboundMessageService(failingUnitOfWork("database is down"));

    await expect(
      service.processEvents([buildWhatsappEvent({ channelExternalId: "PNID", externalId: "wamid.crash" })]),
    ).rejects.toThrow("database is down");

    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ errorMessage: "database is down", waMessageId: "wamid.crash" }),
      "Inbound message failed",
    );
  });

  it("says which delivery status failed and why", async () => {
    const service = new MessageStatusService(failingUnitOfWork("database is down"));

    await expect(
      service.processStatuses([{ channelExternalId: "PNID", externalId: "wamid.crash", status: "read", errorCode: null }]),
    ).rejects.toThrow("database is down");

    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ errorMessage: "database is down", waMessageId: "wamid.crash" }),
      "Delivery status failed",
    );
  });

  it("says which reply job crashed and why", async () => {
    const { conversation } = await createDueConversation(testDb.db);
    vi.spyOn(ReplyQueueRepository.prototype, "unansweredCustomerMessages").mockRejectedValue(new Error("no table"));

    await expect(work()).rejects.toThrow("no table");

    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ errorMessage: "no table", conversationId: conversation.id }),
      "Reply job crashed, it runs again after the lease",
    );
  });

  it("says why the model reply was not usable", async () => {
    await createDueConversation(testDb.db);
    const gemini = createFakeGemini();
    gemini.output = { reply: 1 };

    await buildWorker(testDb.db, { baseUrl, generate: gemini.generate }).processDue(NOW);

    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ errorMessage: expect.stringContaining("primary_intent"), attempts: 1 }),
      expect.stringContaining("Reply attempt 1 failed"),
    );
  });

  it("logs each step of a saved inbound message", async () => {
    const { channel } = await createDueConversation(testDb.db);
    const logs = captureLogs();

    await receive([], channel.externalId);

    expect(logs.messages()).toEqual([
      "Inbound message received",
      "Contact loaded",
      "Conversation created",
      "Message stored",
      "Reply scheduled",
      "Inbound message saved",
    ]);
    expect(logs.fieldsOf("Inbound message received")).toMatchObject({ channelExternalId: channel.externalId });
  });

  it("says that a team message starts the human takeover", async () => {
    const { channel } = await createDueConversation(testDb.db);
    const logs = captureLogs();

    await receive([], channel.externalId, { sender: "team", toPhone: "5599" });

    expect(logs.messages()).toContain("Human takeover started");
  });

  it("says that a delivery status was ignored", async () => {
    const logs = captureLogs();

    await statuses().processStatuses([
      { channelExternalId: "unknown", externalId: "wamid.none", status: "read", errorCode: null },
    ]);

    expect(logs.messages()).toEqual(["Delivery status received", "Delivery status ignored"]);
  });

  it("counts what a webhook has, also when it has nothing", async () => {
    const logs = captureLogs();

    await new WebhookService(inbound(), statuses()).process({ events: [], statuses: [] });

    expect(logs.fieldsOf("Webhook parsed")).toMatchObject({ messages: 0, statuses: 0 });
    expect(logs.fieldsOf("Webhook processed")).toMatchObject({ saved: 0, statusesApplied: 0 });
  });

  it("logs each step of a reply", async () => {
    await createDueConversation(testDb.db);
    const logs = captureLogs();

    await work();

    expect(logs.messages()).toEqual([
      "Conversation claimed",
      "Reply job started",
      "History loaded",
      "Business config loaded",
      "Reply decided",
      "Reply generated",
      "Draft goes to the send",
      "Intake not saved",
      "Reply saved as pending",
      "Sending reply to WhatsApp",
      "Send a text message because the reply has no options",
      "WhatsApp accepted the reply",
      "Reply sent",
    ]);
  });

  it("says when a failed reply runs again", async () => {
    await createDueConversation(testDb.db);
    const logs = captureLogs();
    const gemini = createFakeGemini();
    gemini.error = new Error("model down");

    await buildWorker(testDb.db, { baseUrl, generate: gemini.generate }).processDue(NOW);

    expect(logs.fieldsOf("Reply rescheduled")).toMatchObject({
      attempts: 1,
      processAt: new Date(NOW.getTime() + 30_000),
    });
  });

  it("says that a person has the conversation", async () => {
    await createDueConversation(testDb.db, { humanTakeoverAt: NOW });
    const logs = captureLogs();

    await work();

    expect(logs.messages()).toEqual([
      "Conversation claimed",
      "Reply skipped: a person has the conversation",
      "Messages closed without a reply",
    ]);
  });

  it("logs the model request and its answer", async () => {
    const logs = captureLogs();

    await createModelGenerate()({ system: "s", messages: [{ role: "user", content: "hi" }], schema: buildOutputSchema([]) });

    expect(logs.messages()).toEqual(["Model request started", "Model answered"]);
    expect(logs.fieldsOf("Model answered")).toMatchObject({ model: "mock-model-id", durationMs: expect.any(Number) });
  });
});
