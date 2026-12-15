import { afterEach, describe, expect, it, vi } from "vitest";
import { generateAssistantReply, type ReplyInput } from "../services/assistant-reply.service";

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
    assistant: { language: "en", guardrails: [] },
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

describe("generateAssistantReply", () => {
  it("call the model once and return the parsed output", async () => {
    const generate = vi.fn().mockResolvedValue(output);
    const result = await generateAssistantReply(base, generate);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(generate.mock.calls[0][0].system).toContain("Sol Clinic");
    expect(generate.mock.calls[0][0].prompt).toContain("hi, I am Ana");
    expect(result).toEqual({ ok: true, value: output });
  });

  it("not call the model when the assistant config is invalid", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const generate = vi.fn();
    const bad = { ...base, business: { ...base.business, assistant: { language: "" } } } as unknown as ReplyInput;
    expect(await generateAssistantReply(bad, generate)).toEqual({ ok: false });
    expect(generate).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(expect.stringContaining("Sol Clinic"), expect.anything());
  });

  it("not call the model when intake fields repeat a key", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const generate = vi.fn();
    const field = base.workflows[0].intakeFields[0];
    const bad = { ...base, workflows: [{ ...base.workflows[0], intakeFields: [field, field] }] };
    expect(await generateAssistantReply(bad, generate)).toEqual({ ok: false });
    expect(generate).not.toHaveBeenCalled();
  });

  it("log and return ok false when the model output is invalid", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const generate = vi.fn().mockResolvedValue({ ...output, reply: "" });
    expect(await generateAssistantReply(base, generate)).toEqual({ ok: false });
    expect(error).toHaveBeenCalled();
  });

  it("return ok false when the model chooses an unknown workflow", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const generate = vi.fn().mockResolvedValue({ ...output, workflow: "nope" });
    expect(await generateAssistantReply(base, generate)).toEqual({ ok: false });
  });
});
