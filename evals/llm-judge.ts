import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { ChatGroq } from "@langchain/groq";
import { createToolCallGenerate, withFallback } from "../services/llm";
import { business, workflows } from "./business";
import { evalEnv } from "./env";
import { createJudge, createThrottle, VERDICT_SCHEMA } from "./judge";

// The free Groq plan allows 8K tokens per minute, about 5 judge calls.
const INTERVAL_MS = 12_000;
const MAX_RETRIES = 6;

function createGroqGenerate(modelId: string) {
  const model = new ChatGroq({
    model: modelId,
    temperature: 0,
    maxRetries: MAX_RETRIES,
  }).withStructuredOutput(VERDICT_SCHEMA, { name: "verdict", method: "jsonSchema" });
  const throttle = createThrottle(INTERVAL_MS);

  return async ({ messages }: { messages: { content: string }[] }) => {
    await throttle();
    return model.invoke(messages[0]!.content);
  };
}

// Gonka does not list tool_choice as supported for DeepSeek, so the model selects the tool itself.
function createGonkaGenerate(modelId: string) {
  const gonka = createOpenAICompatible({
    name: "gonka",
    baseURL: "https://proxy.gonkabroker.com/v1",
    apiKey: evalEnv.GONKA_API_KEY,
  });
  return createToolCallGenerate(gonka(modelId), { toolChoice: "auto" });
}

export function createLlmJudge() {
  const generate = withFallback<typeof VERDICT_SCHEMA>(
    createGonkaGenerate(evalEnv.JUDGE_MODEL),
    createGroqGenerate(evalEnv.JUDGE_FALLBACK_MODEL),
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
