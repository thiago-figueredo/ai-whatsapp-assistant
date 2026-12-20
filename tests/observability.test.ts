import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ChannelRepository } from "../db/repositories/channel.repository";
import { createTestDb } from "./db.utils";
import { buildNewChannel, createBusiness } from "./factories";
import { allConversations } from "./inbound-message.utils";
import { createModelGenerate } from "./observability.utils";
import { captureTelemetry } from "./telemetry.utils";
import { createFakeDatafy, SECRET, signedRequest, textMessage } from "./webhook.utils";
import { buildWorker } from "./reply-worker.utils";
import { KEY } from "./channels.utils";

const telemetry = captureTelemetry();
const datafy = createFakeDatafy();
let testDb: Awaited<ReturnType<typeof createTestDb>>;
let app: (typeof import("../src/index"))["app"];
let baseUrl: string;

beforeAll(async () => {
  testDb = await createTestDb();
  baseUrl = await datafy.listen();
  const business = await createBusiness(testDb.db);
  await new ChannelRepository(testDb.db).insert(
    KEY,
    buildNewChannel({ businessId: business.id, externalId: "PNID", phoneNumber: "5511" }),
  );

  vi.stubEnv("WHATSAPP_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "fake");
  vi.stubEnv("DATABASE_URL", testDb.url);
  vi.stubEnv("CREDENTIALS_ENCRYPTION_KEY", KEY);
  vi.stubEnv("DATAFY_BASE_URL", baseUrl);
  vi.stubEnv("ALLOWED_PHONES", "");
  ({ app } = await import("../src/index"));
});

afterAll(async () => {
  datafy.close();
  await testDb.close();
  await telemetry.shutdown();
  vi.unstubAllEnvs();
});

describe("one message, searched by its conversation", () => {
  it("shows the webhook request, the queries, the model call and the send", async () => {
    await app.handle(signedRequest(textMessage));
    await buildWorker(testDb.db, { baseUrl, generate: createModelGenerate() }).processDue(
      new Date(Date.now() + 60_000),
    );

    const [conversation] = await allConversations(testDb.db);
    const found = telemetry.spans().filter((s) => [s.attributes.conversationId].flat().includes(conversation!.id));
    expect(found.map((s) => s.name)).toEqual(
      expect.arrayContaining([
        "POST /whatsapp/webhook",
        "db MessageRepository.insert",
        "db OutboxRepository.insertPending",
        "db OutboxRepository.markSent",
        "chat mock-model-id",
        "whatsapp.send",
      ]),
    );
    expect(JSON.stringify(telemetry.spans().map((s) => s.attributes))).not.toMatch(/5599|wamid/);
  });
});
