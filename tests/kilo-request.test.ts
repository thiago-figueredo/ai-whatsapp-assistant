import { afterEach, describe, expect, it, vi } from "vitest";
import { buildOutputSchema } from "../schemas/ai-assistant-output.schema";
import { createKiloGenerate } from "../services/llm";
import { kiloReply, stubKilo } from "./kilo-request.utils";

afterEach(() => vi.unstubAllGlobals());

const generate = () =>
  createKiloGenerate("nemotron")({
    system: "s",
    messages: [{ role: "user", content: "p" }],
    schema: buildOutputSchema(["quote"]),
  });

describe("createKiloGenerate", () => {
  // With a response format, the free endpoint ends the reply at its first line break.
  it("ask for the answer as a forced tool call, without reasoning", async () => {
    const fetch = stubKilo(kiloReply);

    expect(await generate()).toEqual(kiloReply);

    expect(String(fetch.mock.calls[0]![0])).toBe("https://ai-gateway.kilo.ai/api/v1/chat/completions");
    const body = JSON.parse(fetch.mock.calls[0]![1].body);
    expect(body).not.toHaveProperty("response_format");
    expect(body.tool_choice).toEqual({ type: "function", function: { name: "answer" } });
    expect(body.reasoning).toEqual({ enabled: false });
  });

  it("fail on an answer outside the schema, so the fallback runs", async () => {
    stubKilo({ ...kiloReply, workflow: "support" });

    await expect(generate()).rejects.toThrow();
  });

  it("fail on a plain text answer, so the fallback runs", async () => {
    stubKilo(null);

    await expect(generate()).rejects.toThrow();
  });
});
