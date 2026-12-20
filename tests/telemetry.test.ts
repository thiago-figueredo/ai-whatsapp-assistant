import { generateText } from "ai";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createLogger, otelLogStream } from "../lib/logger";
import { inSpan, tagConversation, traceRepository } from "../lib/telemetry";
import { startTelemetry } from "../lib/telemetry-sdk";
import { buildModel } from "./llm-tracing.utils";
import { captureTelemetry, FakeRepository } from "./telemetry.utils";

const telemetry = captureTelemetry();
const repository = traceRepository(new FakeRepository());
const logger = createLogger(otelLogStream);

beforeEach(() => telemetry.reset());
afterAll(() => telemetry.shutdown());

describe("telemetry", () => {
  it("stamps the conversation on the spans and logs that follow the tag", async () => {
    await inSpan("job", async () => {
      tagConversation("conversation-1");
      await repository.find("value");
      logger.info({ status: "sent" }, "Reply sent");
    });

    expect(telemetry.span("db FakeRepository.find").attributes.conversationId).toBe("conversation-1");
    expect(telemetry.span("job").attributes.conversationId).toBe("conversation-1");
    const [record] = telemetry.records();
    expect(record).toMatchObject({
      body: "Reply sent",
      severityText: "info",
      attributes: { conversationId: "conversation-1", status: "sent" },
    });
    expect(record!.spanContext!.traceId).toBe(telemetry.span("job").spanContext().traceId);
  });

  it("gives a parent span every conversation of its child spans", async () => {
    await inSpan("request", async () => {
      for (const id of ["conversation-1", "conversation-2"]) {
        await inSpan("event", async () => tagConversation(id));
      }
    });

    expect(telemetry.span("request").attributes.conversationId).toEqual(["conversation-1", "conversation-2"]);
    expect(telemetry.spans().filter((s) => s.name === "event").map((s) => s.attributes.conversationId)).toEqual([
      "conversation-1",
      "conversation-2",
    ]);
  });

  it("records a repository query as a child span without its values", async () => {
    await inSpan("job", () => repository.find("secret-value"));

    const query = telemetry.span("db FakeRepository.find");
    expect(query.parentSpanContext?.spanId).toBe(telemetry.span("job").spanContext().spanId);
    expect(query.attributes).toEqual({ "db.system": "postgresql", "db.operation.name": "FakeRepository.find" });
  });

  it("records the error of a failed query without its values", async () => {
    await expect(inSpan("job", () => repository.fail("secret-value"))).rejects.toThrow();

    const query = telemetry.span("db FakeRepository.fail");
    expect(query.status).toMatchObject({ code: 2, message: "relation does not exist" });
    expect(JSON.stringify(telemetry.spans().map((s) => [s.attributes, s.status, s.events]))).not.toContain(
      "secret-value",
    );
  });

  it("records no query span outside a span", async () => {
    expect(await repository.find("value")).toEqual(["row"]);
    expect(telemetry.spans()).toEqual([]);
  });

  it("puts the model call under the current span", async () => {
    await inSpan("job", async () => {
      tagConversation("conversation-1");
      await generateText({ model: buildModel("Hello"), prompt: "Oi" });
    });

    const { traceId } = telemetry.span("job").spanContext();
    const calls = telemetry.spans().filter((s) => s.name !== "job");
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every((s) => s.spanContext().traceId === traceId)).toBe(true);
    expect(calls.every((s) => s.attributes.conversationId === "conversation-1")).toBe(true);
    expect(JSON.stringify(calls.map((s) => s.attributes))).toContain("Oi");
  });
});

describe("startTelemetry", () => {
  it("exports nothing without an exporter endpoint", async () => {
    const disabled = startTelemetry({ serviceName: "test", endpoint: "" });

    await expect(disabled.shutdown()).resolves.toBeUndefined();
  });
});

describe("logger", () => {
  it("writes the conversation of the current span on the line", async () => {
    const lines: Record<string, unknown>[] = [];
    const stdout = createLogger({ write: (line: string) => void lines.push(JSON.parse(line)) });

    await inSpan("job", async () => {
      tagConversation("conversation-1");
      stdout.info("Reply sent");
    });

    expect(lines).toEqual([expect.objectContaining({ conversationId: "conversation-1" })]);
  });
});
