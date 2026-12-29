import { generateText } from "ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { enableLlmTracing, flushTraces, traceReply } from "../lib/tracing";
import { buildFailingModel, buildModel, captureRuns } from "./llm-tracing.utils";

enableLlmTracing();

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("traceReply", () => {
  it("sends the model call as a child of the conversation run", async () => {
    const runs = captureRuns();

    await traceReply("conversation-1", () => generateText({ model: buildModel("Hello"), prompt: "Oi" }));
    await flushTraces();

    const [reply, ...children] = runs();
    expect(reply).toMatchObject({ name: "whatsapp-reply", extra: { metadata: { thread_id: "conversation-1" } } });
    expect(JSON.stringify(children.map((run) => run.inputs))).toContain("Oi");
    expect(children.every((run) => run.trace_id === reply!.trace_id)).toBe(true);
  });

  it("records the error of a failed model call", async () => {
    const runs = captureRuns();
    const model = buildFailingModel("rate limit");

    const reply = traceReply("conversation-1", () => generateText({ model, prompt: "Oi", maxRetries: 0 }));

    await expect(reply).rejects.toThrow("rate limit");
    await flushTraces();
    expect(runs.errors().join()).toContain("rate limit");
  });
});
