import { MockLanguageModelV4 } from "ai/test";
import { Client } from "langsmith";
import { vi } from "vitest";

export function captureRuns() {
  vi.stubEnv("LANGSMITH_TRACING", "true");
  const created = vi.spyOn(Client.prototype, "createRun").mockResolvedValue(undefined);
  const updated = vi.spyOn(Client.prototype, "updateRun").mockResolvedValue(undefined);
  return Object.assign(() => created.mock.calls.map(([run]) => run), {
    errors: () => updated.mock.calls.flatMap(([, run]) => run.error ?? []),
  });
}

export const buildFailingModel = (message: string) =>
  new MockLanguageModelV4({
    doGenerate: async () => {
      throw new Error(message);
    },
  });

export const buildModel = (text: string) =>
  new MockLanguageModelV4({
    doGenerate: {
      content: [{ type: "text", text }],
      finishReason: { unified: "stop", raw: "stop" },
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 1, text: 1, reasoning: 0 },
      },
      warnings: [],
    },
  });
