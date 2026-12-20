import { MockLanguageModelV4 } from "ai/test";
import { createToolCallGenerate } from "../services/llm";
import { MODEL_OUTPUT } from "./reply-worker.utils";

export const createModelGenerate = () =>
  createToolCallGenerate(
    new MockLanguageModelV4({
      doGenerate: {
        content: [{ type: "tool-call", toolCallId: "1", toolName: "answer", input: JSON.stringify(MODEL_OUTPUT) }],
        finishReason: { unified: "tool-calls", raw: "tool_calls" },
        usage: {
          inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 1, text: 1, reasoning: 0 },
        },
        warnings: [],
      },
    }),
    { toolChoice: "auto" },
  );
