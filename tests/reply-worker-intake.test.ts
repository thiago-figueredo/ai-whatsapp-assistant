import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "./db.utils";
import {
  buildWorker,
  contactRow,
  conversationRow,
  createDueConversation,
  createFakeGemini,
  MODEL_OUTPUT,
  NOW,
  SECOND_MS,
  sendDuringModelCalls,
  setConversationIntake,
  unscheduleAllConversations,
} from "./reply-worker.utils";
import { createFakeDatafy } from "./webhook.utils";
import { createWorkflow } from "./factories";
import { logger } from "../lib/logger";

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
  gemini.during = undefined;
  vi.spyOn(logger, "error").mockImplementation(() => {});
});

const FIELDS = [
  { key: "name", label: "Name", type: "text" as const, example: "Ana" },
  { key: "city", label: "City", type: "text" as const, example: "Imperatriz" },
];

const intake = (collected: Record<string, string>) => ({
  ...MODEL_OUTPUT,
  primary_intent: "intake",
  intents: ["intake"],
  workflow: "quote",
  collected_data: Object.entries(collected).map(([key, value]) => ({ key, value })),
  reply: "Which city?",
});

const run = (now = NOW) => buildWorker(testDb.db, { baseUrl, generate: gemini.generate }).processDue(now);

async function setup() {
  const due = await createDueConversation(testDb.db);
  const workflow = await createWorkflow(testDb.db, {
    businessId: due.business.id,
    slug: "quote",
    intakeFields: FIELDS,
    completionMessage: "All received.",
  });
  return { ...due, workflow };
}

const sentText = () => JSON.parse(datafy.requests[0]!.body).text.body;

describe("intake saved by the reply worker", () => {
  it("saves the workflow and the collected data", async () => {
    const { conversation, contact, workflow } = await setup();
    gemini.output = intake({ name: "Ana" });

    await run();

    expect(await conversationRow(testDb.db, conversation.id)).toMatchObject({
      workflowId: workflow.id,
      collectedData: { name: "Ana" },
    });
    expect((await contactRow(testDb.db, contact.id)).humanTakeoverAt).toBeNull();
    expect(sentText()).toBe("Which city?");
  });

  it("keeps the saved values that the model does not repeat", async () => {
    const { conversation, workflow } = await setup();
    await setConversationIntake(testDb.db, conversation.id, { workflowId: workflow.id, collectedData: { name: "Ana" } });
    gemini.output = intake({});

    await run();

    expect((await conversationRow(testDb.db, conversation.id)).collectedData).toEqual({ name: "Ana" });
    expect(gemini.calls[0]!.system).toContain('Current workflow: "quote"');
  });

  it("keeps the saved data when the reply has no workflow", async () => {
    const { conversation, workflow } = await setup();
    await setConversationIntake(testDb.db, conversation.id, { workflowId: workflow.id, collectedData: { name: "Ana" } });
    gemini.output = MODEL_OUTPUT;

    await run();

    expect(await conversationRow(testDb.db, conversation.id)).toMatchObject({
      workflowId: workflow.id,
      collectedData: { name: "Ana" },
    });
  });

  it("sends the completion message and gives the conversation to a person", async () => {
    const { conversation, contact, workflow } = await setup();
    await setConversationIntake(testDb.db, conversation.id, { workflowId: workflow.id, collectedData: { name: "Ana" } });
    gemini.output = intake({ city: "Imperatriz" });

    await run();

    expect(sentText()).toBe("All received.");
    expect((await contactRow(testDb.db, contact.id)).humanTakeoverAt).toEqual(NOW);
  });

  it("does not hand over when the send fails", async () => {
    const { contact } = await setup();
    gemini.output = intake({ name: "Ana", city: "Imperatriz" });
    datafy.status = 429;

    await run();

    expect((await contactRow(testDb.db, contact.id)).humanTakeoverAt).toBeNull();
  });

  it("saves the intake and hands over only with the draft that is sent", async () => {
    const due = await setup();
    const nextRun = new Date(NOW.getTime() + 10 * SECOND_MS);
    gemini.output = intake({ name: "Ana", city: "Imperatriz" });
    sendDuringModelCalls(testDb.db, due, gemini, ["my city is São Luís"]);

    await run();

    expect(datafy.requests).toHaveLength(0);
    expect(await conversationRow(testDb.db, due.conversation.id)).toMatchObject({ workflowId: null, collectedData: {} });
    expect((await contactRow(testDb.db, due.contact.id)).humanTakeoverAt).toBeNull();

    gemini.output = intake({ name: "Ana", city: "São Luís" });
    await run(nextRun);

    expect(sentText()).toBe("All received.");
    expect((await conversationRow(testDb.db, due.conversation.id)).collectedData).toEqual({ name: "Ana", city: "São Luís" });
    expect((await contactRow(testDb.db, due.contact.id)).humanTakeoverAt).toEqual(nextRun);
  });
});
