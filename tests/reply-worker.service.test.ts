import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { conversations, messages } from "../db/schema";
import { SendOutcomeUnknownError } from "../src/whatsapp/provider";
import { createTestDb } from "./db.utils";
import {
  buildWorker,
  conversationRow,
  createDueConversation,
  createFakeGemini,
  MODEL_OUTPUT,
  messagesOf,
  NOW,
  SECOND_MS,
} from "./reply-worker.utils";
import { createFakeDatafy } from "./webhook.utils";
import { createMessage, createWorkflow } from "./factories";
import { DatafyProvider } from "../src/whatsapp/datafy.provider";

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
beforeEach(() => {
  datafy.reset();
  gemini.calls.length = 0;
  gemini.output = MODEL_OUTPUT;
  gemini.error = undefined;
  gemini.during = undefined;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const worker = () => buildWorker(testDb.db, { baseUrl, generate: gemini.generate });
const after = (seconds: number) => new Date(NOW.getTime() + seconds * SECOND_MS);

describe("ReplyWorkerService.processDue", () => {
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

    expect(gemini.calls[0]!.prompt).toBe("bot: old answer\ncustomer: new question");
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

  it("puts a message that arrives during the model call in the next group", async () => {
    const { conversation } = await createDueConversation(testDb.db, { bodies: ["first"] });
    const lateProcessAt = after(10);
    gemini.during = async () => {
      await createMessage(testDb.db, { conversationId: conversation.id, body: "late" });
      await testDb.db.update(conversations).set({ processAt: lateProcessAt }).where(eq(conversations.id, conversation.id));
    };

    await worker().processDue(NOW);

    const late = (await messagesOf(testDb.db, conversation.id)).find((m) => m.body === "late")!;
    expect(late.answeredAt).toBeNull();
    expect((await conversationRow(testDb.db, conversation.id)).processAt).toEqual(lateProcessAt);
  });

  it("keeps the contact row locked from the send to the save", async () => {
    const { contact, conversation } = await createDueConversation(testDb.db);
    const provider = new DatafyProvider({ baseUrl, webhookSecret: "x" });
    let lockCode: unknown;
    vi.spyOn(provider, "sendText").mockImplementation(async () => {
      lockCode = await testDb.client`select id from contacts where id = ${contact.id} for update nowait`.then(
        () => "free",
        (error: { code: string }) => error.code,
      );
      return { externalId: "wamid.locked" };
    });

    await buildWorker(testDb.db, { baseUrl, generate: gemini.generate, provider }).processDue(NOW);

    expect(lockCode).toBe("55P03");
    expect((await messagesOf(testDb.db, conversation.id)).some((m) => m.externalId === "wamid.locked")).toBe(true);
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
      expect(console.error).toHaveBeenCalled();
    });

    it("retries when the send is refused", async () => {
      const { conversation } = await createDueConversation(testDb.db);
      datafy.status = 500;
      await worker().processDue(NOW);
      expect((await conversationRow(testDb.db, conversation.id)).processAt).toEqual(after(30));
    });

    it("does not send again when the send outcome is unknown", async () => {
      const { conversation } = await createDueConversation(testDb.db);
      const provider = new DatafyProvider({ baseUrl, webhookSecret: "x" });
      vi.spyOn(provider, "sendText").mockRejectedValue(new SendOutcomeUnknownError());

      await buildWorker(testDb.db, { baseUrl, generate: gemini.generate, provider }).processDue(NOW);

      expect(datafy.requests).toHaveLength(0);
      const [message] = await failedGroup(conversation.id);
      expect(message!.failedAt).toEqual(NOW);
      expect((await conversationRow(testDb.db, conversation.id)).processAt).toBeNull();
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
      expect((await conversationRow(testDb.db, conversation.id)).processAt).toBeNull();
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining("wamid.taken"));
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
