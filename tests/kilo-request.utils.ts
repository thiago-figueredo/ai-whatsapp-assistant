import { vi } from "vitest";

export const kiloReply = {
  primary_intent: "intake",
  intents: ["intake"],
  workflow: "quote",
  collected_data: [],
  needs_human: false,
  reply: "Nome\nCidade",
  options: [],
  confidence: "high",
};

const toolMessage = (input: object) => ({
  role: "assistant",
  content: null,
  tool_calls: [{ id: "call", type: "function", function: { name: "answer", arguments: JSON.stringify(input) } }],
});

export function stubKilo(input: object | null) {
  const message = input ? toolMessage(input) : { role: "assistant", content: "Olá!" };
  const fetch = vi.fn().mockImplementation(async () =>
    Response.json({
      id: "1",
      created: 0,
      model: "nemotron",
      choices: [{ index: 0, finish_reason: input ? "tool_calls" : "stop", message }],
    }),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
