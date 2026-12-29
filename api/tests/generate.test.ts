import { AI_ASSISTANT_OUTPUT_SCHEMA } from "../schemas/ai-assistant-output.schema";
import { generateText } from "ai";
import { describe, expect, it, vi } from "vitest";
import { createAssistantGenerate, createGeminiGenerate } from "../services/llm";
import { logger } from "../lib/logger";

vi.mock("ai", async (original) => ({
  ...(await original<object>()),
  generateText: vi.fn(),
}));

describe("createGeminiGenerate", () => {
  it("report the token usage of the reply", async () => {
    const usage = { inputTokens: 12, outputTokens: 3 };
    vi.mocked(generateText).mockResolvedValue({
      output: { reply: "oi" },
      usage,
    } as never);
    const onUsage = vi.fn();
    const messages = [{ role: "user" as const, content: "p" }];

    const output = await createGeminiGenerate(
      "model",
      onUsage,
    )({ system: "s", schema: AI_ASSISTANT_OUTPUT_SCHEMA, messages });

    expect(output).toEqual({ reply: "oi" });
    expect(generateText).toHaveBeenCalledWith(
      expect.objectContaining({ instructions: "s", messages }),
    );
    expect(onUsage).toHaveBeenCalledWith(usage);
  });
});

describe("createAssistantGenerate", () => {
  it("call Nemotron first and Gemini when Nemotron fails", async () => {
    vi.spyOn(logger, "error").mockImplementation(() => {});
    vi.mocked(generateText)
      .mockReset()
      .mockRejectedValueOnce(new Error("rate limit"))
      .mockResolvedValue({ output: { reply: "oi" }, usage: {} } as never);
    const generate = createAssistantGenerate({
      kilo: "nemotron",
      gemini: "gemini",
      geminiFallback: "other",
    });

    await generate({ system: "s", schema: AI_ASSISTANT_OUTPUT_SCHEMA, messages: [{ role: "user", content: "p" }] });

    const models = vi
      .mocked(generateText)
      .mock.calls.map(([args]) => (args.model as { modelId: string }).modelId);
    expect(models).toEqual(["nemotron", "gemini"]);
  });
});
