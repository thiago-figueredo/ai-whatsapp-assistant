import { describe, expect, it } from "vitest";
import { AI_ASSISTANT_OUTPUT_SCHEMA } from "../schemas/ai-assistant-output.schema";

const valid = {
  primary_intent: "intake",
  intents: ["intake", "question"],
  workflow: "quote",
  collected_data: [{ key: "city", value: "Imperatriz" }],
  needs_human: false,
  reply: "Thanks! What is your monthly usage?",
  confidence: "high",
};

describe("AI_ASSISTANT_OUTPUT_SCHEMA", () => {
  it("accept a typical Gemini output", () => {
    expect(AI_ASSISTANT_OUTPUT_SCHEMA.safeParse(valid).success).toBe(true);
  });

  it("accept no workflow and no data", () => {
    const output = { ...valid, workflow: null, collected_data: [], primary_intent: "greeting", intents: ["greeting"] };
    expect(AI_ASSISTANT_OUTPUT_SCHEMA.safeParse(output).success).toBe(true);
  });

  it("reject an unknown intent", () => {
    expect(AI_ASSISTANT_OUTPUT_SCHEMA.safeParse({ ...valid, primary_intent: "cotacao" }).success).toBe(false);
  });

  it("reject an empty reply", () => {
    expect(AI_ASSISTANT_OUTPUT_SCHEMA.safeParse({ ...valid, reply: "" }).success).toBe(false);
  });

  it("reject a Portuguese confidence value", () => {
    expect(AI_ASSISTANT_OUTPUT_SCHEMA.safeParse({ ...valid, confidence: "alta" }).success).toBe(false);
  });

  it("reject a missing needs_human", () => {
    const { needs_human: _omit, ...rest } = valid;
    expect(AI_ASSISTANT_OUTPUT_SCHEMA.safeParse(rest).success).toBe(false);
  });

  it("reject repeated keys in collected_data", () => {
    const output = { ...valid, collected_data: [{ key: "city", value: "A" }, { key: "city", value: "B" }] };
    expect(AI_ASSISTANT_OUTPUT_SCHEMA.safeParse(output).success).toBe(false);
  });
});
