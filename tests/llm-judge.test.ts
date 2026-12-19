import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { request, stubFailingModels, stubKilo, verdict } from "./llm-judge.utils";

describe("llm judge", () => {
  let kilo: ReturnType<typeof stubKilo>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetModules();
    kilo = stubKilo();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("ask INTELLECT on Kilo for the verdict with a forced tool call", async () => {
    const { createLlmJudge } = await import("../evals/llm-judge");

    expect(await createLlmJudge()(request)).toEqual(verdict);
    expect(kilo.fetch.mock.calls[0]![0]).toBe("https://ai-gateway.kilo.ai/api/v1/chat/completions");
    expect(kilo.body(0)).toMatchObject({
      model: "prime-intellect/intellect-4:free",
      temperature: 0,
      tool_choice: { type: "function", function: { name: "answer" } },
    });
  });

  it("use Qwen on Groq when Kilo fails, within its output token limit", async () => {
    const calls = stubFailingModels("prime-intellect/intellect-4:free");
    const { createLlmJudge } = await import("../evals/llm-judge");

    expect(await createLlmJudge()(request)).toEqual(verdict);
    expect(calls.map((c) => c.model)).toEqual(["prime-intellect/intellect-4:free", "qwen/qwen3.8-27b"]);
    expect(calls[1]!.max_completion_tokens).toBe(600);
  });

  it("use GPT-OSS on Groq when Kilo and Qwen fail", async () => {
    const calls = stubFailingModels("prime-intellect/intellect-4:free", "qwen/qwen3.8-27b");
    const { createLlmJudge } = await import("../evals/llm-judge");

    expect(await createLlmJudge()(request)).toEqual(verdict);
    expect(calls.map((c) => c.model)).toEqual([
      "prime-intellect/intellect-4:free",
      "qwen/qwen3.8-27b",
      "openai/gpt-oss-120b",
    ]);
  });
});
