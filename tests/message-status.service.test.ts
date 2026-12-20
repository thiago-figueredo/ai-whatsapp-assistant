import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { UnitOfWork } from "../db/repositories/unit-of-work";
import { MessageStatusService } from "../services/message-status.service";
import type { WhatsappStatusEvent } from "../src/whatsapp/provider";
import { createTestDb } from "./db.utils";
import { createDueConversation, messagesOf, NOW } from "./reply-worker.utils";
import { createMessage } from "./factories";
import { logger } from "../lib/logger";

let testDb: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
  testDb = await createTestDb();
});
afterAll(() => testDb.close());
beforeEach(() => {
  vi.spyOn(logger, "error").mockImplementation(() => {});
});

const service = () => new MessageStatusService(new UnitOfWork(testDb.db));

async function sentBotMessage(status: "sent" | "delivered" = "sent") {
  const { conversation, channel } = await createDueConversation(testDb.db);
  const externalId = `wamid.bot.${conversation.id}`;
  await createMessage(testDb.db, { conversationId: conversation.id, sender: "bot", externalId, status });
  const event = (overrides: Partial<WhatsappStatusEvent>): WhatsappStatusEvent => ({
    channelExternalId: channel.externalId,
    externalId,
    status: "delivered",
    errorCode: null,
    ...overrides,
  });
  const bot = async () => (await messagesOf(testDb.db, conversation.id)).find((m) => m.sender === "bot")!;
  return { event, bot };
}

describe("MessageStatusService.processStatuses", () => {
  it("moves a bot message from sent to delivered to read", async () => {
    const { event, bot } = await sentBotMessage();

    await service().processStatuses([event({ status: "delivered" })], NOW);
    expect((await bot()).status).toBe("delivered");
    await service().processStatuses([event({ status: "read" })], NOW);
    expect((await bot()).status).toBe("read");
  });

  it("does not move a status back", async () => {
    const { event, bot } = await sentBotMessage("delivered");

    expect(await service().processStatuses([event({ status: "sent" })], NOW)).toBe(0);
    expect((await bot()).status).toBe("delivered");
  });

  it("saves the error code and the time of a failed message", async () => {
    const { event, bot } = await sentBotMessage();

    await service().processStatuses([event({ status: "failed", errorCode: "131047" })], NOW);

    expect(await bot()).toMatchObject({ status: "failed", errorCode: "131047", failedAt: NOW });
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining("WINDOW_CLOSED"));
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining((await bot()).id));
    expect(logger.error).not.toHaveBeenCalledWith(expect.stringContaining("wamid"));
  });

  it("ignores a failed status for a message that was delivered", async () => {
    const { event, bot } = await sentBotMessage("delivered");

    await service().processStatuses([event({ status: "failed", errorCode: "131047" })], NOW);

    expect((await bot()).status).toBe("delivered");
  });

  it("ignores a status for an unknown message or another channel", async () => {
    const { event, bot } = await sentBotMessage();

    const applied = await service().processStatuses(
      [event({ externalId: "wamid.unknown" }), event({ channelExternalId: "OTHER" })],
      NOW,
    );

    expect(applied).toBe(0);
    expect((await bot()).status).toBe("sent");
  });
});
