import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { messages } from "../db/schema";
import { SendOutcomeUnknownError } from "../src/whatsapp/provider";
import { createTestDb } from "./db.utils";
import {
  buildWorker,
  conversationRow,
  crashDuringSend,
  createDueConversation,
  createFakeGemini,
  MODEL_OUTPUT,
  messagesOf,
  NOW,
  receiveCustomerMessage,
  receiveTeamMessage,
  SECOND_MS,
  sendDuringModelCalls,
  unscheduleAllConversations,
} from "./reply-worker.utils";
import { createFakeDatafy } from "./webhook.utils";
import { createMessage, createWorkflow } from "./factories";
import { DatafyProvider } from "../src/whatsapp/datafy.provider";
import { logger } from "../lib/logger";
import { captureRuns } from "./llm-tracing.utils";

const datafy = createFakeDatafy();
const gemini = createFakeGemini();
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
  datafy.reset();
  gemini.calls.length = 0;
  gemini.output = MODEL_OUTPUT;
  gemini.error = undefined;
  gemini.during = undefined;
  vi.spyOn(logger, "error").mockImplementation(() => {});
});

const worker = () => buildWorker(testDb.db, { baseUrl, generate: gemini.generate });
const after = (seconds: number) => new Date(NOW.getTime() + seconds * SECOND_MS);

describe("ReplyWorkerService.processDue", () => {
  it("sends the options of the reply as buttons", async () => {
    await createDueConversation(testDb.db);
    gemini.output = { ...MODEL_OUTPUT, options: ["Price", "Question"] };

    await worker().processDue(NOW);

    expect(JSON.parse(datafy.requests[0]!.body)).toMatchObject({
      type: "interactive",
      interactive: { type: "button", body: { text: "We open at 9." } },
    });
  });

  it("sends the reply and saves it as a bot message with the wamid", async () => {
    const { conversation, customerMessages } = await createDueConversation(testDb.db, { bodies: ["hi", "price?"] });

    await worker().processDue(NOW);

    const sent = JSON.parse(datafy.requests[0]!.body);
    expect(sent).toMatchObject({ to: "5599", text: { body: "We open at 9." } });
    expect(datafy.requests[0]!.authorization).toBe("Bearer sk_live_super-secret-token-1234");
    const rows = await messagesOf(testDb.db, conversation.id);
    expect(rows.find((m) => m.sender === "bot")).toMatchObject({ externalId: datafy.sentWamid, body: "We open at 9." });
    for (const { id } of customerMessages) {
      expect(rows.find((m) => m.id === id)!.answeredAt).toEqual(NOW);
    }
    expect((await conversationRow(testDb.db, conversation.id)).processAt).toBeNull();
  });

  it("traces the reply under the conversation", async () => {
    const runs = captureRuns();
    const { conversation } = await createDueConversation(testDb.db);

    await worker().processDue(NOW);

    expect(runs()[0]).toMatchObject({ name: "whatsapp-reply", extra: { metadata: { thread_id: conversation.id } } });
    vi.unstubAllEnvs();
  });

  it("gives the model the whole history and the new messages", async () => {
    const { conversation } = await createDueConversation(testDb.db, { bodies: ["new question"] });
    await createMessage(testDb.db, {
      conversationId: conversation.id,
      sender: "bot",
      body: "old answer",
      createdAt: new Date(NOW.getTime() - 3600_000),
      answeredAt: NOW,
    });

    await worker().processDue(NOW);

    expect(gemini.calls[0]!.messages).toEqual([
      { role: "assistant", content: "old answer" },
      { role: "user", content: "new question" },
    ]);
  });

  it("gives the model the business and the workflows of the channel", async () => {
    const { business } = await createDueConversation(testDb.db, { business: { name: "Sol Clinic" } });
    await createWorkflow(testDb.db, { businessId: business.id, slug: "booking" });

    await worker().processDue(NOW);

    expect(gemini.calls[0]!.system).toContain("Sol Clinic");
    expect(gemini.calls[0]!.system).toContain("booking");
  });

  it("does nothing for a conversation that is not due", async () => {
    await createDueConversation(testDb.db, { processAt: after(60) });
    await worker().processDue(NOW);
    expect(datafy.requests).toHaveLength(0);
    expect(gemini.calls).toHaveLength(0);
  });

  it("skips the model in the human stage and marks the messages answered", async () => {
    const { conversation, customerMessages } = await createDueConversation(testDb.db, {
      humanTakeoverAt: new Date(NOW.getTime() - 1000),
    });

    await worker().processDue(NOW);

    expect(gemini.calls).toHaveLength(0);
    expect(datafy.requests).toHaveLength(0);
    const [message] = await messagesOf(testDb.db, conversation.id);
    expect(message!.id).toBe(customerMessages[0]!.id);
    expect(message!.answeredAt).toEqual(NOW);
    expect((await conversationRow(testDb.db, conversation.id)).processAt).toBeNull();
  });

  it("does not answer twice when two workers run together", async () => {
    await createDueConversation(testDb.db);
    await Promise.all([worker().processDue(NOW), worker().processDue(NOW)]);
    expect(datafy.requests).toHaveLength(1);
  });

  it("saves a pending bot message before the send and marks it sent after", async () => {
    const { conversation, customerMessages } = await createDueConversation(testDb.db);
    const provider = new DatafyProvider({ baseUrl, webhookSecret: "x" });
    let during: Awaited<ReturnType<typeof messagesOf>> = [];
    vi.spyOn(provider, "sendText").mockImplementation(async () => {
      during = await messagesOf(testDb.db, conversation.id);
      return { externalId: "wamid.after" };
    });

    await buildWorker(testDb.db, { baseUrl, generate: gemini.generate, provider }).processDue(NOW);

    const pending = during.find((m) => m.sender === "bot");
    expect(pending).toMatchObject({ status: "pending", externalId: null, body: "We open at 9." });
    expect(during.find((m) => m.id === customerMessages[0]!.id)!.answeredAt).toEqual(NOW);
    const bot = (await messagesOf(testDb.db, conversation.id)).find((m) => m.sender === "bot");
    expect(bot).toMatchObject({ id: pending!.id, status: "sent", externalId: "wamid.after" });
  });

  it("does not send again when a pending bot message is left by a crash", async () => {
    const { conversation, customerMessages } = await createDueConversation(testDb.db);
    await crashDuringSend(testDb.db, { baseUrl, generate: gemini.generate });
    gemini.calls.length = 0;

    await worker().processDue(after(1000));

    expect(datafy.requests).toHaveLength(0);
    expect(gemini.calls).toHaveLength(0);
    const rows = await messagesOf(testDb.db, conversation.id);
    expect(rows.find((m) => m.sender === "bot")!.status).toBe("unconfirmed");
    expect(rows.find((m) => m.id === customerMessages[0]!.id)!.answeredAt).toEqual(NOW);
    expect((await conversationRow(testDb.db, conversation.id)).processAt).toBeNull();
    expect(logger.error).toHaveBeenCalled();
  });

  it("answers a customer message that arrives after an interrupted send", async () => {
    const due = await createDueConversation(testDb.db, { bodies: ["first"] });
    await crashDuringSend(testDb.db, { baseUrl, generate: gemini.generate });
    await receiveCustomerMessage(testDb.db, due, "second");

    await worker().processDue(after(1000));

    expect(datafy.requests).toHaveLength(1);
    const rows = await messagesOf(testDb.db, due.conversation.id);
    expect(rows.find((m) => m.body === "first")!.answeredAt).toEqual(NOW);
    expect(rows.find((m) => m.body === "second")!.answeredAt).toEqual(after(1000));
    expect(rows.filter((m) => m.sender === "bot").map((m) => m.status).sort()).toEqual(["sent", "unconfirmed"]);
    expect((await conversationRow(testDb.db, due.conversation.id)).processAt).toBeNull();
  });

  it("leases a conversation only when its turn comes", async () => {
    const first = await createDueConversation(testDb.db);
    const second = await createDueConversation(testDb.db);
    const leased: number[] = [];
    gemini.during = async () => {
      const rows = await Promise.all(
        [first, second].map(({ conversation }) => conversationRow(testDb.db, conversation.id)),
      );
      leased.push(rows.filter(({ processAt }) => processAt && processAt > NOW).length);
    };

    await worker().processDue(NOW);

    expect(leased[0]).toBe(1);
    expect(datafy.requests).toHaveLength(2);
  });

  describe("messages that arrive while the reply is written", () => {
    const repliesOf = async (conversationId: string) =>
      (await messagesOf(testDb.db, conversationId)).filter((m) => m.sender === "bot");

    it("discards the draft and answers the whole group in one reply", async () => {
      const due = await createDueConversation(testDb.db, { bodies: ["a question"] });
      sendDuringModelCalls(testDb.db, due, gemini, ["how long?"]);

      await worker().processDue(NOW);

      expect(datafy.requests).toHaveLength(0);
      expect((await conversationRow(testDb.db, due.conversation.id)).processAt).toEqual(after(10));

      await worker().processDue(after(10));

      expect(datafy.requests).toHaveLength(1);
      expect(gemini.calls[1]!.messages.map((m) => m.content)).toEqual(["a question", "how long?"]);
      expect(await repliesOf(due.conversation.id)).toHaveLength(1);
      expect(await conversationRow(testDb.db, due.conversation.id)).toMatchObject({
        processAt: null,
        discardedDrafts: 0,
      });
    });

    it("sends the third draft and answers the latest message in the next reply", async () => {
      const due = await createDueConversation(testDb.db, { bodies: ["first"] });
      sendDuringModelCalls(testDb.db, due, gemini, ["second", "third", "fourth"]);

      for (const seconds of [0, 10, 20]) await worker().processDue(after(seconds));

      expect(gemini.calls[2]!.messages.map((m) => m.content)).toEqual(["first", "second", "third"]);
      expect(gemini.calls).toHaveLength(4);
      expect(datafy.requests).toHaveLength(2);
      expect(gemini.calls[3]!.messages.map((m) => m.content)).toContain("fourth");
      expect(await conversationRow(testDb.db, due.conversation.id)).toMatchObject({ discardedDrafts: 0 });
    });

    it("sends nothing when a team member writes", async () => {
      const due = await createDueConversation(testDb.db);
      gemini.during = async () => {
        await receiveTeamMessage(testDb.db, due, "I take it from here");
      };

      await worker().processDue(NOW);

      expect(datafy.requests).toHaveLength(0);
      expect(await repliesOf(due.conversation.id)).toHaveLength(0);
      const [first] = await messagesOf(testDb.db, due.conversation.id);
      expect(first!.answeredAt).toEqual(NOW);
      expect((await conversationRow(testDb.db, due.conversation.id)).processAt).toBeNull();
    });
  });

  describe("failures", () => {
    const failedGroup = (conversationId: string) =>
      testDb.db
        .select()
        .from(messages)
        .where(and(eq(messages.conversationId, conversationId), eq(messages.sender, "customer")));

    it.each([
      [1, 30],
      [2, 120],
      [3, 600],
    ])("retries after attempt %i in %i seconds", async (attempt, seconds) => {
      const { conversation } = await createDueConversation(testDb.db);
      gemini.error = new Error("model down");
      for (let i = 1; i <= attempt; i++) {
        await worker().processDue(after(i * 1000));
      }
      const lastRun = after(attempt * 1000);
      expect((await conversationRow(testDb.db, conversation.id)).processAt).toEqual(
        new Date(lastRun.getTime() + seconds * SECOND_MS),
      );
      expect((await failedGroup(conversation.id))[0]).toMatchObject({ attempts: attempt, failedAt: null });
    });

    it("marks the group failed after the last retry", async () => {
      const { conversation } = await createDueConversation(testDb.db);
      gemini.error = new Error("model down");
      for (let i = 1; i <= 4; i++) await worker().processDue(after(i * 1000));

      const [message] = await failedGroup(conversation.id);
      expect(message!.failedAt).toEqual(after(4000));
      expect((await conversationRow(testDb.db, conversation.id)).processAt).toBeNull();
      expect(logger.error).toHaveBeenCalled();
    });

    it("retries when the send is refused", async () => {
      const { conversation } = await createDueConversation(testDb.db);
      datafy.status = 503;
      await worker().processDue(NOW);
      expect((await conversationRow(testDb.db, conversation.id)).processAt).toEqual(after(30));
    });

    it("keeps the bot message unconfirmed and does not send again when the send outcome is unknown", async () => {
      const { conversation } = await createDueConversation(testDb.db);
      const provider = new DatafyProvider({ baseUrl, webhookSecret: "x" });
      vi.spyOn(provider, "sendText").mockRejectedValue(new SendOutcomeUnknownError());

      await buildWorker(testDb.db, { baseUrl, generate: gemini.generate, provider }).processDue(NOW);

      expect(datafy.requests).toHaveLength(0);
      const rows = await messagesOf(testDb.db, conversation.id);
      expect(rows.find((m) => m.sender === "bot")).toMatchObject({ status: "unconfirmed", externalId: null });
      expect(rows.find((m) => m.sender === "customer")).toMatchObject({ answeredAt: NOW, failedAt: null });
      expect((await conversationRow(testDb.db, conversation.id)).processAt).toBeNull();
      expect(logger.error).toHaveBeenCalled();
    });

    it.each([500, 502, 504])("does not send again after HTTP %i, because Meta may have the message", async (status) => {
      const { conversation } = await createDueConversation(testDb.db);
      datafy.status = status;

      await worker().processDue(NOW);
      await worker().processDue(after(1000));

      expect(datafy.requests).toHaveLength(1);
      const rows = await messagesOf(testDb.db, conversation.id);
      expect(rows.find((m) => m.sender === "bot")).toMatchObject({ status: "unconfirmed", externalId: null });
      expect(rows.find((m) => m.sender === "customer")).toMatchObject({ answeredAt: NOW, failedAt: null, attempts: 0 });
      expect((await conversationRow(testDb.db, conversation.id)).processAt).toBeNull();
    });

    it("removes the pending bot message and reopens the group when the send is refused", async () => {
      const { conversation } = await createDueConversation(testDb.db);
      datafy.status = 503;
      await worker().processDue(NOW);
      expect((await messagesOf(testDb.db, conversation.id)).some((m) => m.sender === "bot")).toBe(false);
      expect((await failedGroup(conversation.id))[0]!.answeredAt).toBeNull();
    });

    it("sends the reply on the retry after a refused send", async () => {
      const { conversation } = await createDueConversation(testDb.db);
      datafy.status = 503;
      await worker().processDue(NOW);
      datafy.reset();

      await worker().processDue(after(30));

      expect(datafy.requests).toHaveLength(1);
      expect((await failedGroup(conversation.id))[0]!.answeredAt).toEqual(after(30));
    });

    it("does not send again after an error that does not prove the message was not sent", async () => {
      const { conversation } = await createDueConversation(testDb.db);
      const provider = new DatafyProvider({ baseUrl, webhookSecret: "x" });
      vi.spyOn(provider, "sendText").mockRejectedValue(new Error("unexpected"));

      await buildWorker(testDb.db, { baseUrl, generate: gemini.generate, provider }).processDue(NOW);

      const rows = await messagesOf(testDb.db, conversation.id);
      expect(rows.find((m) => m.sender === "bot")!.status).toBe("unconfirmed");
      expect(rows.find((m) => m.sender === "customer")!.answeredAt).toEqual(NOW);
      expect((await conversationRow(testDb.db, conversation.id)).processAt).toBeNull();
    });

    it.each([
      [400, { error: { code: 131047, message: "(#131047) Re-engagement" } }, "131047"],
      [400, { error: { code: 131026, message: "(#131026) Undeliverable" } }, "131026"],
      [400, { error: { code: 131049, message: "(#131049) Throttled" } }, "131049"],
      [400, { error: { code: 100, message: "(#100) Invalid" } }, "100"],
    ])("fails the group at once for a permanent error (%j)", async (status, body, code) => {
      const { conversation } = await createDueConversation(testDb.db);
      datafy.status = status;
      datafy.responseBody = body;

      await worker().processDue(NOW);

      const [message] = await failedGroup(conversation.id);
      expect(message).toMatchObject({ answeredAt: null, failedAt: NOW, errorCode: code, attempts: 0 });
      expect((await conversationRow(testDb.db, conversation.id)).processAt).toBeNull();
      expect((await messagesOf(testDb.db, conversation.id)).some((m) => m.sender === "bot")).toBe(false);
      expect(logger.error).toHaveBeenCalled();
    });

    it("waits the time that Datafy asks for after a rate limit", async () => {
      const { conversation } = await createDueConversation(testDb.db);
      datafy.status = 429;
      datafy.responseBody = { statusCode: 429, message: "Rate limit excedido (60 req/min). Tente novamente em 90s." };

      await worker().processDue(NOW);

      expect((await conversationRow(testDb.db, conversation.id)).processAt).toEqual(after(90));
      expect((await failedGroup(conversation.id))[0]).toMatchObject({ attempts: 1, failedAt: null });
    });

    it("holds the conversation without counting an attempt when the channel is blocked", async () => {
      const { conversation } = await createDueConversation(testDb.db);
      datafy.status = 402;
      datafy.responseBody = { statusCode: 402, message: "Assinatura inativa." };

      await worker().processDue(NOW);

      expect((await conversationRow(testDb.db, conversation.id)).processAt).toEqual(after(600));
      expect((await failedGroup(conversation.id))[0]).toMatchObject({ answeredAt: null, attempts: 0, failedAt: null });
      expect(logger.error).toHaveBeenCalled();
    });

    it("retries and does not call the model when the business config is invalid", async () => {
      const { conversation } = await createDueConversation(testDb.db, { business: { summary: "" } });

      await worker().processDue(NOW);

      expect((await conversationRow(testDb.db, conversation.id)).processAt).toEqual(after(30));
      expect(gemini.calls).toHaveLength(0);
      expect(datafy.requests).toHaveLength(0);
    });

    it("does not send again when the save fails after the send", async () => {
      const { channel, conversation, customerMessages } = await createDueConversation(testDb.db);
      await createMessage(testDb.db, {
        conversationId: conversation.id,
        externalId: "wamid.taken",
        sender: "bot",
        answeredAt: NOW,
      });
      const provider = new DatafyProvider({ baseUrl, webhookSecret: "x" });
      const send = vi.spyOn(provider, "sendText").mockResolvedValue({ externalId: "wamid.taken" });
      const failingSave = buildWorker(testDb.db, { baseUrl, generate: gemini.generate, provider });

      await failingSave.processDue(NOW);
      await failingSave.processDue(after(1000));

      const sends = send.mock.calls.filter(([props]) => props.phoneNumberId === channel.externalId);
      expect(sends).toHaveLength(1);
      const rows = await messagesOf(testDb.db, conversation.id);
      expect(rows.find((m) => m.id === customerMessages[0]!.id)).toMatchObject({ answeredAt: NOW, failedAt: null });
      expect(rows.find((m) => m.status === "unconfirmed")).toMatchObject({ sender: "bot", externalId: null });
      expect((await conversationRow(testDb.db, conversation.id)).processAt).toBeNull();
      const unconfirmed = rows.find((m) => m.status === "unconfirmed")!;
      expect(logger.error).toHaveBeenCalledWith(
        expect.objectContaining({ event: "reply.unconfirmed", replyId: unconfirmed.id }),
        expect.not.stringContaining("wamid"),
      );
    });

    it("retries when the model output is invalid", async () => {
      const { conversation } = await createDueConversation(testDb.db);
      gemini.output = { reply: "" };
      await worker().processDue(NOW);
      expect((await conversationRow(testDb.db, conversation.id)).processAt).toEqual(after(30));
      expect(datafy.requests).toHaveLength(0);
    });
  });
});
