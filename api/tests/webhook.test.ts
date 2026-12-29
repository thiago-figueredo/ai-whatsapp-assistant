import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ChannelRepository } from "../db/repositories/channel.repository";
import { createTestDb } from "./db.utils";
import { buildNewChannel, createBusiness } from "./factories";
import { allConversations, allMessages } from "./inbound-message.utils";
import { metadata, SECRET, signedRequest, statusEvent, textMessage, webhook, type PostOptions } from "./webhook.utils";
import { logger } from "../lib/logger";
import { captureLogs } from "./flow-logs.utils";

const ENCRYPTION_KEY = "webhook-test-key-0123456789-abcdefghij";

let testDb: Awaited<ReturnType<typeof createTestDb>>;
let app: (typeof import("../src/index"))["app"];

beforeAll(async () => {
  testDb = await createTestDb();
  const business = await createBusiness(testDb.db);
  await new ChannelRepository(testDb.db).insert(
    ENCRYPTION_KEY,
    buildNewChannel({ businessId: business.id, externalId: "PNID", phoneNumber: "5511" }),
  );

  vi.stubEnv("WHATSAPP_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "fake");
  vi.stubEnv("GROQ_API_KEY", "fake");
  vi.stubEnv("DATABASE_URL", testDb.url);
  vi.stubEnv("CREDENTIALS_ENCRYPTION_KEY", ENCRYPTION_KEY);
  vi.stubEnv("DATAFY_BASE_URL", "http://localhost:1/v1");
  vi.stubEnv("PORT", "3000");
  vi.spyOn(logger, "error").mockImplementation(() => {});

  ({ app } = await import("../src/index"));
});

afterAll(async () => {
  await testDb.close();
  vi.unstubAllEnvs();
});

const post = (payload: unknown, options?: PostOptions) => app.handle(signedRequest(payload, options));

const messageWith = (id: string, phoneNumberId = "PNID") =>
  webhook({
    metadata: { ...metadata, phone_number_id: phoneNumberId },
    messages: [{ from: "5599", id, type: "text", text: { body: "oi" } }],
  });

describe("POST /whatsapp/webhook", () => {
  it("accepts a status event and saves no message", async () => {
    const before = (await allMessages(testDb.db)).length;

    const response = await post(statusEvent("delivered"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ received: 0 });
    expect(await allMessages(testDb.db)).toHaveLength(before);
  });

  it.each([
    ["a wrong secret", { secret: "wrong" }],
    ["an old timestamp", { ageSeconds: 600 }],
    ["a changed body", { sentBody: "{}" }],
  ])("rejects %s with 401 and saves nothing", async (_, options) => {
    const before = (await allMessages(testDb.db)).length;

    expect((await post(textMessage, options)).status).toBe(401);
    expect(await allMessages(testDb.db)).toHaveLength(before);
  });

  it("rejects a request without a signature", async () => {
    const response = await app.handle(
      new Request("http://localhost/whatsapp/webhook", { method: "POST", body: "{}" }),
    );

    expect(response.status).toBe(401);
  });

  it("says why a signature was rejected", async () => {
    const logs = captureLogs();

    await post(textMessage, { secret: "wrong" });

    expect(logs.fieldsOf("Webhook signature rejected")).toMatchObject({ reason: "signature_mismatch" });
  });

  it("logs the body before the other steps, also for a wrong signature", async () => {
    const logs = captureLogs();

    await post({ a: 1 }, { secret: "wrong" });

    expect(logs.messages()[0]).toBe("Webhook received");
    expect(logs.fieldsOf("Webhook received")).toMatchObject({ webhookBody: expect.stringContaining('"a": 1') });
  });

  it("says why a body was rejected", async () => {
    const logs = captureLogs();

    await post({ a: 1 });

    expect(logs.fieldsOf("Webhook body rejected")).toMatchObject({ reason: expect.any(String) });
  });

  it.each([
    ["text that is not JSON", "nope"],
    ["JSON that is not a webhook", { a: 1 }],
  ])("returns 400 for %s", async (_, payload) => {
    expect((await post(payload)).status).toBe(400);
  });

  it.each([
    ["a status event", { metadata, statuses: [{}] }],
    ["an account event", { event: "APPROVED" }],
  ])("ignores %s", async (_, value) => {
    const response = await post(webhook(value));

    expect(await response.json()).toEqual({ received: 0 });
  });

  it("saves a text message and sets processAt", async () => {
    const response = await post(messageWith("wamid.save"));

    expect(await response.json()).toEqual({ received: 1 });
    const [message] = (await allMessages(testDb.db)).filter((m) => m.externalId === "wamid.save");
    expect(message).toMatchObject({ sender: "customer", body: "oi", fromPhone: "5599" });
    const conversation = (await allConversations(testDb.db)).find((c) => c.id === message!.conversationId);
    expect(conversation!.processAt).not.toBeNull();
  });

  it("saves a duplicate delivery once", async () => {
    await post(messageWith("wamid.twice"));
    const second = await post(messageWith("wamid.twice"));

    expect(await second.json()).toEqual({ received: 0 });
    expect((await allMessages(testDb.db)).filter((m) => m.externalId === "wamid.twice")).toHaveLength(1);
  });

  it("returns 200 and saves nothing for an unknown phone number id", async () => {
    const response = await post(messageWith("wamid.unknown", "UNKNOWN"));

    expect(response.status).toBe(200);
    expect((await allMessages(testDb.db)).filter((m) => m.externalId === "wamid.unknown")).toHaveLength(0);
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ event: "inbound.unknown_channel_config" }),
      "No channel for phone number id UNKNOWN. Set channels.external_id to this value.",
    );
  });
});
