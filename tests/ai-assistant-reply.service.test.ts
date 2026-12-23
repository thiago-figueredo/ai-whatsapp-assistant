import { afterEach, describe, expect, it, vi } from "vitest";
import { buildSystemPrompt } from "../prompts/generic-ai-assistant.prompt";
import { AIAssistantReplyService, type ReplyInput } from "../services/ai-assistant-reply.service";
import { logger } from "../lib/logger";

afterEach(() => vi.restoreAllMocks());

const output = {
  primary_intent: "intake",
  intents: ["intake"],
  workflow: "booking",
  collected_data: [{ key: "name", value: "Ana" }],
  needs_human: false,
  reply: "Which day?",
  options: [],
  confidence: "high",
};

const base: ReplyInput = {
  business: {
    name: "Sol Clinic",
    summary: "A clinic.",
    services: ["Cleaning"],
    aiAssistant: { language: "en", guardrails: [] },
    welcomeMessage: null,
  },
  workflows: [
    {
      slug: "booking",
      whenToUse: "Book a visit.",
      intakeFields: [
        { key: "name", label: "Name", type: "text" as const, example: "Ana" },
        { key: "phone", label: "Phone", type: "text" as const, example: "5599" },
      ],
      completionMessage: "Done.",
      title: "Book a visit",
    },
  ],
  state: { workflowSlug: null, collectedData: {}, isFirstMessage: true },
  history: [{ role: "user", content: "hi, I am Ana" }],
};

const service = new AIAssistantReplyService();

describe("AIAssistantReplyService", () => {
  it("call the model once and return the parsed output", async () => {
    const generate = vi.fn().mockResolvedValue(output);
    const result = await service.generateReply(base, generate);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(generate).toHaveBeenCalledWith({
      system: buildSystemPrompt(base),
      messages: base.history,
      schema: expect.anything(),
    });
    expect(result).toMatchObject({ ok: true, value: output });
  });

  it("keep the options of the model", async () => {
    const generate = vi.fn().mockResolvedValue({ ...output, options: ["Price", "Question"] });
    const result = await service.generateReply(base, generate);
    expect(result).toMatchObject({ ok: true, value: { options: ["Price", "Question"] } });
  });

  it("set needs_human when the intent is support", async () => {
    const generate = vi.fn().mockResolvedValue({ ...output, primary_intent: "support", intents: ["support"] });
    const result = await service.generateReply(base, generate);
    expect(result).toMatchObject({ ok: true, value: { needs_human: true } });
  });

  it.each([true, false])("keep the flag of the model when the customer asks for a person: %s", async (needs_human) => {
    const request = { ...output, primary_intent: "human_request", intents: ["human_request"], needs_human };
    const result = await service.generateReply(base, vi.fn().mockResolvedValue(request));
    expect(result).toMatchObject({ ok: true, value: { needs_human } });
  });

  it("fix the WhatsApp format of the reply", async () => {
    const generate = vi.fn().mockResolvedValue({ ...output, reply: String.raw`**Name:**\n**City:**` });
    const result = await service.generateReply(base, generate);
    expect(result).toMatchObject({ ok: true, value: { reply: "*Name:*\n*City:*" } });
  });

  it("put each field of the workflow on its own line", async () => {
    const generate = vi.fn().mockResolvedValue({ ...output, reply: "Tell me:  **Name:**" });
    const result = await service.generateReply(base, generate);
    expect(result).toMatchObject({ ok: true, value: { reply: "Tell me:\n*Name:*" } });
  });

  it.each([
    ["the model", [{ key: "name", value: "Ana" }], {}],
    ["the conversation state", [], { name: "Ana" }],
  ])("add only the fields that %s does not have to a list that is missing", async (_, collected_data, collectedData) => {
    const [workflow] = base.workflows;
    const date = { key: "date", label: "Day", type: "text" as const, example: "Monday" };
    const input = {
      ...base,
      workflows: [{ ...workflow!, intakeFields: [workflow!.intakeFields[0]!, date] }],
      state: { ...base.state, collectedData },
    };
    const generate = vi.fn().mockResolvedValue({ ...output, collected_data, reply: "I need:" });
    const result = await service.generateReply(input, generate);
    expect(result).toMatchObject({ ok: true, value: { reply: "I need:\n*Day:*" } });
  });

  it("not call the model when the AI assistant config is invalid", async () => {
    const error = vi.spyOn(logger, "error").mockImplementation(() => {});
    const generate = vi.fn();
    const bad = { ...base, business: { ...base.business, aiAssistant: { language: "" } } } as unknown as ReplyInput;
    expect(await service.generateReply(bad, generate)).toMatchObject({ ok: false });
    expect(generate).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(expect.anything(), expect.stringContaining("Sol Clinic"));
  });

  it("remove a repeated intake key and then call the model", async () => {
    const generate = vi.fn().mockResolvedValue(output);
    const [workflow] = base.workflows;
    const [name] = workflow.intakeFields;
    const date = { key: "date", label: "Day", type: "text" as const, example: "Tuesday" };
    const repeated = {
      ...base,
      workflows: [
        { ...workflow, intakeFields: [name, date, { ...name, label: "Full name" }] },
      ],
    };
    const deduplicated = {
      ...base,
      workflows: [{ ...workflow, intakeFields: [name, date] }],
    };

    const result = await service.generateReply(repeated, generate);

    expect(result).toMatchObject({ ok: true, value: output });
    expect(generate).toHaveBeenCalledTimes(1);
    expect(generate).toHaveBeenCalledWith({
      system: buildSystemPrompt(deduplicated),
      messages: base.history,
      schema: expect.anything(),
    });
  });

  it("log and return ok false when the model output is invalid", async () => {
    const error = vi.spyOn(logger, "error").mockImplementation(() => {});
    const generate = vi.fn().mockResolvedValue({ ...output, reply: "" });
    expect(await service.generateReply(base, generate)).toMatchObject({ ok: false });
    expect(error).toHaveBeenCalled();
  });

  it("return ok false when the model chooses an unknown workflow", async () => {
    vi.spyOn(logger, "error").mockImplementation(() => {});
    const generate = vi.fn().mockResolvedValue({ ...output, workflow: "nope" });
    expect(await service.generateReply(base, generate)).toEqual({
      ok: false,
      reason: expect.stringContaining("workflow"),
    });
  });

  it("allow only the workflows of the business in the output schema", async () => {
    const generate = vi.fn().mockResolvedValue(output);
    await service.generateReply(base, generate);
    const { schema } = generate.mock.calls[0]![0];

    expect(schema.safeParse(output).success).toBe(true);
    expect(schema.safeParse({ ...output, workflow: null }).success).toBe(true);
    expect(schema.safeParse({ ...output, workflow: "support" }).success).toBe(false);
  });

  it("allow only a null workflow when the business has none", async () => {
    const generate = vi.fn().mockResolvedValue({ ...output, workflow: null });
    await service.generateReply({ ...base, workflows: [] }, generate);
    const { schema } = generate.mock.calls[0]![0];

    expect(schema.safeParse({ ...output, workflow: null }).success).toBe(true);
    expect(schema.safeParse(output).success).toBe(false);
  });

  const replyWith = async (modelOutput: object, replyInput: ReplyInput) => {
    const result = await service.generateReply(replyInput, vi.fn().mockResolvedValue(modelOutput));
    if (!result.ok) throw new Error(result.reason);
    return result;
  };

  describe("welcome message", () => {
    const welcomeMessage = "Welcome!\n\nHow can I help?";
    const input = { ...base, business: { ...base.business, welcomeMessage } };
    const greeting = { ...output, primary_intent: "greeting", intents: ["greeting"], workflow: null, collected_data: [] };

    it("answers a first greeting with one option for each workflow and starts none", async () => {
      const { value } = await replyWith({ ...greeting, workflow: "booking" }, input);

      expect(value).toMatchObject({ reply: welcomeMessage, options: ["Book a visit"], workflow: null });
    });

    it.each([
      ["a later message", greeting, { ...input, state: { ...input.state, isFirstMessage: false } }],
      ["a first message with a request", output, input],
      ["a question", { ...greeting, primary_intent: "question" }, input],
      ["a request for a person", { ...greeting, needs_human: true }, input],
      ["a business without a welcome message", greeting, base],
    ] as [string, object, ReplyInput][])("keeps the model reply for %s", async (_, modelOutput, replyInput) => {
      expect((await replyWith(modelOutput, replyInput)).value.reply).toBe(output.reply);
    });
  });

  describe("intake", () => {
    it("is complete when every field has a value", async () => {
      const collected_data = [...output.collected_data, { key: "phone", value: "5599" }];

      const result = await replyWith({ ...output, collected_data }, base);

      expect(result.intake).toEqual({
        workflowSlug: "booking",
        collectedData: { name: "Ana", phone: "5599" },
        complete: true,
      });
      expect(result.value).toMatchObject({ reply: "Done.", options: [] });
    });

    it("is not complete when the customer needs a person", async () => {
      const state = { ...base.state, collectedData: { phone: "5599" } };

      const result = await replyWith({ ...output, needs_human: true }, { ...base, state });

      expect(result.intake.complete).toBe(false);
      expect(result.value.reply).toBe(output.reply);
    });

    it("drops the values that the new workflow does not have", async () => {
      const state = { workflowSlug: "old", collectedData: { name: "Ana", size: "big" }, isFirstMessage: false };

      const result = await replyWith({ ...output, collected_data: [] }, { ...base, state });

      expect(result.intake.collectedData).toEqual({ name: "Ana" });
    });
  });
});
