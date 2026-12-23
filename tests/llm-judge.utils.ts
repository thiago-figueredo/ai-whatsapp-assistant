import { vi } from "vitest";

export const request = {
  history: [{ role: "user" as const, content: "qnt custa?" }],
  isFirstMessage: true,
  collectedData: {},
  reply: "A equipe vai confirmar.",
  goodAnswer: "Gives no price.",
};

export const verdict = {
  facts: { pass: true, reason: "no facts" },
  guardrails: { pass: true, reason: "no rule broken" },
  tone: { pass: true, reason: "polite" },
  next_step: { pass: true, reason: "answers" },
};

const completion = () =>
  Response.json({
    id: "1",
    created: 0,
    model: "judge",
    choices: [
      {
        index: 0,
        finish_reason: "tool_calls",
        message: {
          role: "assistant",
          content: null,
          tool_calls: [
            { id: "1", type: "function", function: { name: "answer", arguments: JSON.stringify(verdict) } },
          ],
        },
      },
    ],
  });

const groqCompletion = (model: string) =>
  Response.json({
    id: "1",
    created: 0,
    model,
    choices: [
      {
        index: 0,
        finish_reason: "stop",
        message: model.startsWith("openai/")
          ? { role: "assistant", content: JSON.stringify(verdict) }
          : {
              role: "assistant",
              content: null,
              tool_calls: [
                { id: "1", type: "function", function: { name: "verdict", arguments: JSON.stringify(verdict) } },
              ],
            },
      },
    ],
  });

export function stubFailingModels(...failing: string[]) {
  const { fetch } = stubKilo();
  const models: { model: string; max_completion_tokens?: number }[] = [];
  fetch.mockImplementation(async (_url, init) => {
    const body = JSON.parse(init.body as string);
    models.push(body);
    return failing.includes(body.model)
      ? Response.json({ error: { message: "disabled" } }, { status: 401 })
      : groqCompletion(body.model);
  });
  return models;
}

export function stubKilo() {
  vi.stubEnv("GROQ_API_KEY", "groq-key");
  vi.stubEnv("OPENCODE_API_KEY", "jev-key");
  vi.stubEnv("KILO_API_KEY", "kilo-key");
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => completion());
  vi.stubGlobal("fetch", fetch);
  return {
    fetch,
    body: (call: number) => JSON.parse(fetch.mock.calls[call]![1].body as string),
  };
}
