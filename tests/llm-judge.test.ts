import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SUITES } from "../evals/suites";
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

    expect(await createLlmJudge(SUITES.solar.knowledge)(request)).toEqual({ ...verdict, judge: "prime-intellect/intellect-4:free" });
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

    expect(await createLlmJudge(SUITES.solar.knowledge)(request)).toEqual({ ...verdict, judge: "qwen/qwen3.8-27b" });
    expect(calls.map((c) => c.model)).toEqual(["prime-intellect/intellect-4:free", "qwen/qwen3.8-27b"]);
    expect(calls[1]!.max_completion_tokens).toBe(600);
  });

  it("not ask a failed model again until its pause is over", async () => {
    const calls = stubFailingModels("prime-intellect/intellect-4:free");
    const { createLlmJudge } = await import("../evals/llm-judge");
    const judge = createLlmJudge(SUITES.solar.knowledge);
    const askedModels = () => calls.splice(0).map((c) => c.model);

    await judge(request);
    expect(askedModels()).toEqual(["prime-intellect/intellect-4:free", "qwen/qwen3.8-27b"]);

    await vi.advanceTimersByTimeAsync(60_000);
    await judge(request);
    expect(askedModels()).toEqual(["qwen/qwen3.8-27b"]);

    await vi.advanceTimersByTimeAsync(10 * 60_000);
    await judge(request);
    expect(askedModels()).toEqual(["prime-intellect/intellect-4:free", "qwen/qwen3.8-27b"]);
  });

  it("use GPT-OSS on Groq when Kilo and Qwen fail", async () => {
    const calls = stubFailingModels("prime-intellect/intellect-4:free", "qwen/qwen3.8-27b");
    const { createLlmJudge } = await import("../evals/llm-judge");

    expect(await createLlmJudge(SUITES.solar.knowledge)(request)).toEqual({ ...verdict, judge: "openai/gpt-oss-120b" });
    expect(calls.map((c) => c.model)).toEqual([
      "prime-intellect/intellect-4:free",
      "qwen/qwen3.8-27b",
      "openai/gpt-oss-120b",
    ]);
  });
});
