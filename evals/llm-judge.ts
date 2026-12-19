import { ChatGroq } from "@langchain/groq";
import { createToolCallGenerate, kilo, withFallback } from "../services/llm";
import { business, workflows } from "./business";
import { evalEnv } from "./env";
import { createJudge, createThrottle, VERDICT_SCHEMA } from "./judge";

// The free Groq plan allows 8K tokens per minute, about 5 judge calls.
const GROQ_INTERVAL_MS = 12_000;
const MAX_RETRIES = 6;
// The free plan rejects a Qwen request that can return more than 1,000 tokens.
const QWEN_MAX_TOKENS = 600;

function createGroqGenerate(modelId: string) {
  // LangChain allows native JSON Schema only for the GPT-OSS models.
  const isGptOss = modelId.startsWith("openai/gpt-oss");
  const model = new ChatGroq({
    model: modelId,
    temperature: 0,
    maxTokens: isGptOss ? undefined : QWEN_MAX_TOKENS,
    maxRetries: MAX_RETRIES,
  }).withStructuredOutput(VERDICT_SCHEMA, { name: "verdict", method: isGptOss ? "jsonSchema" : "functionCalling" });
  const throttle = createThrottle(GROQ_INTERVAL_MS);

  return async ({ messages }: { messages: { content: string }[] }) => {
    await throttle();
    return model.invoke(messages[0]!.content);
  };
}

export function createLlmJudge() {
  const generate = withFallback<typeof VERDICT_SCHEMA>(
    createToolCallGenerate(kilo(evalEnv.JUDGE_MODEL), {
      temperature: 0,
      toolChoice: { type: "tool", toolName: "answer" },
    }),
    withFallback(
      createGroqGenerate(evalEnv.JUDGE_FALLBACK_MODEL),
      createGroqGenerate(evalEnv.JUDGE_LAST_FALLBACK_MODEL),
    ),
  );

  return createJudge(
    (prompt) =>
      generate({
        system: "Judge the reply. Follow the instructions in the message. Send the verdicts with the answer tool.",
        messages: [{ role: "user", content: prompt }],
        schema: VERDICT_SCHEMA,
      }),
    { business, workflows },
  );
}
