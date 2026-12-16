import { afterEach, describe, expect, it, vi } from "vitest";
import { buildSystemPrompt } from "../prompts/generic-ai-assistant.prompt";
import { AIAssistantReplyService, type ReplyInput } from "../services/ai-assistant-reply.service";

afterEach(() => vi.restoreAllMocks());

const output = {
  primary_intent: "intake",
  intents: ["intake"],
  workflow: "booking",
  collected_data: [{ key: "name", value: "Ana" }],
  needs_human: false,
  reply: "Which day?",
  confidence: "high",
};

const base: ReplyInput = {
  business: {
    name: "Sol Clinic",
    summary: "A clinic.",
    services: ["Cleaning"],
    aiAssistant: { language: "en", guardrails: [] },
  },
  workflows: [
    {
      slug: "booking",
      whenToUse: "Book a visit.",
      intakeFields: [{ key: "name", label: "Name", type: "text", example: "Ana" }],
      completionMessage: "Done.",
    },
  ],
  state: { workflowSlug: null, collectedData: {}, isFirstMessage: true },
  history: "customer: hi, I am Ana",
};

const service = new AIAssistantReplyService();

describe("AIAssistantReplyService", () => {
  it("call the model once and return the parsed output", async () => {
    const generate = vi.fn().mockResolvedValue(output);
    const result = await service.generateReply(base, generate);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(generate).toHaveBeenCalledWith({
      system: buildSystemPrompt(base),
      prompt: base.history,
    });
    expect(result).toEqual({ ok: true, value: output });
  });

  it("not call the model when the AI assistant config is invalid", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const generate = vi.fn();
    const bad = { ...base, business: { ...base.business, aiAssistant: { language: "" } } } as unknown as ReplyInput;
    expect(await service.generateReply(bad, generate)).toEqual({ ok: false });
    expect(generate).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(expect.stringContaining("Sol Clinic"), expect.anything());
  });

  it("remove a repeated intake key and then call the model", async () => {
    const generate = vi.fn().mockResolvedValue(output);
    const [workflow] = base.workflows;
    const [name] = workflow.intakeFields;
    const date = { key: "date", label: "Day", type: "text", example: "Tuesday" };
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

    expect(result).toEqual({ ok: true, value: output });
    expect(generate).toHaveBeenCalledTimes(1);
    expect(generate).toHaveBeenCalledWith({
      system: buildSystemPrompt(deduplicated),
      prompt: base.history,
    });
  });

  it("log and return ok false when the model output is invalid", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const generate = vi.fn().mockResolvedValue({ ...output, reply: "" });
    expect(await service.generateReply(base, generate)).toEqual({ ok: false });
    expect(error).toHaveBeenCalled();
  });

  it("return ok false when the model chooses an unknown workflow", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const generate = vi.fn().mockResolvedValue({ ...output, workflow: "nope" });
    expect(await service.generateReply(base, generate)).toEqual({ ok: false });
  });
});
