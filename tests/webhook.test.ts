import { inspect } from "node:util";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { insertChannel } from "../db/channels";
import { businesses } from "../db/schema";
import { createTestDb } from "./db.utils";
import {
  createFakeDatafy,
  createFakeGemini,
  intent,
  metadata,
  type PostOptions,
  SECRET,
  signedRequest,
  textMessage,
  webhook,
} from "./webhook.utils";

const datafy = createFakeDatafy();
const gemini = createFakeGemini();
const ENCRYPTION_KEY = "webhook-test-key-0123456789-abcdefghij";

let testDb: Awaited<ReturnType<typeof createTestDb>>;

let app: (typeof import("../src/index"))["app"];
let WhatsappService: (typeof import("../services/whatsapp-service"))["WhatsappService"];

beforeAll(async () => {
  const datafyUrl = await datafy.listen();
  testDb = await createTestDb();
  const databaseUrl = new URL(process.env.TEST_DATABASE_URL ?? "postgres://app:app@localhost:5432/app");
  databaseUrl.pathname = `/${testDb.client.options.database}`;
  const [business] = await testDb.db
    .insert(businesses)
    .values({
      name: "Business",
      email: "webhook@example.com",
      summary: "We sell things.",
      services: ["A"],
      assistant: { language: "en", guardrails: [] },
    })
    .returning();
  await insertChannel(testDb.db, ENCRYPTION_KEY, {
    businessId: business!.id,
    provider: "datafy",
    externalId: "PNID",
    phoneNumber: "5511",
    providerToken: "sk_test",
  });

  // Set all variables, so that no value from a local .env file is used.
  vi.stubEnv("WHATSAPP_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "fake");
  vi.stubEnv("DATABASE_URL", databaseUrl.toString());
  vi.stubEnv("CREDENTIALS_ENCRYPTION_KEY", ENCRYPTION_KEY);
  vi.stubEnv("DATAFY_BASE_URL", datafyUrl);
  vi.stubEnv("PORT", "3000");
  vi.stubGlobal("fetch", gemini.fetch);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});

  // The env is read at import time, so import after the stubs.
  ({ app } = await import("../src/index"));
  ({ WhatsappService } = await import("../services/whatsapp-service"));
});

afterAll(async () => {
  datafy.close();
  await testDb.close();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  datafy.reset();
  gemini.reset();
});

const post = (payload: unknown, options?: PostOptions) =>
  app.handle(signedRequest(payload, options));

describe("POST /whatsapp/webhook", () => {
  it.each([
    ["a wrong secret", { secret: "wrong" }],
    ["an old timestamp", { ageSeconds: 600 }],
    ["a changed body", { sentBody: "{}" }],
  ])("rejects %s", async (_, options) => {
    expect((await post(textMessage, options)).status).toBe(401);
  });

  it("rejects a request without a signature", async () => {
    const response = await app.handle(
      new Request("http://localhost/whatsapp/webhook", { method: "POST", body: "{}" }),
    );

    expect(response.status).toBe(401);
  });

  it.each([
    ["text that is not JSON", "nope"],
    ["JSON that is not a webhook", { a: 1 }],
  ])("returns 400 for %s", async (_, payload) => {
    expect((await post(payload)).status).toBe(400);
  });

  it.each([
    ["a status event", { metadata, statuses: [{}] }],
    ["an image", { metadata, messages: [{ from: "1", id: "2", type: "image", image: {} }] }],
    ["an account event", { event: "APPROVED" }],
  ])("ignores %s", async (_, value) => {
    const response = await post(webhook(value));

    expect(await response.json()).toEqual({ received: 0 });
    expect(gemini.fetch).not.toHaveBeenCalled();
  });

  it("replies to a text message", async () => {
    const response = await post(textMessage);

    expect(await response.json()).toEqual({ received: 1 });
    await vi.waitFor(() => expect(datafy.requests).toHaveLength(1));
    const [sent] = datafy.requests;
    expect(sent.path).toBe("/v1/PNID/messages");
    expect(sent.authorization).toBe("Bearer sk_test");
    expect(JSON.parse(sent.body)).toMatchObject({
      to: "5599",
      text: { body: intent.resposta },
    });
  });
});

describe("model fallback", () => {
  it("uses the fallback model when the main model fails", async () => {
    gemini.failingModels.add("gemini-3-flash-preview");

    await post(textMessage);

    await vi.waitFor(() => expect(datafy.requests).toHaveLength(1));
    expect(gemini.calledModels()).toEqual(["gemini-3-flash-preview", "gemini-3.5-flash-lite"]);
  });

  it("sends nothing when the phone number has no channel", async () => {
    await post(
      webhook({
        metadata: { ...metadata, phone_number_id: "UNKNOWN" },
        messages: [{ from: "5599", id: "wamid.1", type: "text", text: { body: "oi" } }],
      }),
    );

    await vi.waitFor(() =>
      expect(console.error).toHaveBeenCalledWith(
        "Failed to reply to wamid.1",
        expect.objectContaining({ message: expect.stringContaining("No channel") }),
      ),
    );
    expect(datafy.requests).toHaveLength(0);
  });

  it("sends nothing when all models fail", async () => {
    gemini.failingModels.add("gemini-3-flash-preview").add("gemini-3.5-flash-lite");

    await post(textMessage);

    await vi.waitFor(() =>
      expect(console.error).toHaveBeenCalledWith(
        "Failed to reply to wamid.1",
        expect.anything(),
      ),
    );
    expect(datafy.requests).toHaveLength(0);
  });
});

describe("WhatsappService.sendText", () => {
  it("does not expose the token in an error", async () => {
    datafy.status = 401;

    const error: Error = await WhatsappService.sendText({
      token: "sk_test",
      phoneNumberId: "PNID",
      to: "1",
      body: "a",
    }).then(
      () => expect.fail("sendText did not fail"),
      (reason) => reason,
    );

    expect(error.message).toMatch(/^Datafy send failed: 401/);
    expect(inspect(error)).not.toContain("sk_test");
  });
});
