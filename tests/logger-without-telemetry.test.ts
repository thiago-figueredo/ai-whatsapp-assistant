import { afterAll, describe, expect, it } from "vitest";
import { createLogger } from "../lib/logger";
import { inSpan, tagConversation } from "../lib/telemetry";
import { startTelemetry } from "../lib/telemetry-sdk";

const telemetry = startTelemetry({ serviceName: "test", endpoint: "" });

afterAll(() => telemetry.shutdown());

describe("logger without an exporter endpoint", () => {
  it("writes the conversation of the current span on the line", async () => {
    const lines: Record<string, unknown>[] = [];
    const logger = createLogger({ write: (line: string) => void lines.push(JSON.parse(line)) });

    await inSpan("job", async () => {
      tagConversation("conversation-1");
      logger.info("Reply sent");
    });

    expect(lines).toEqual([expect.objectContaining({ conversationId: "conversation-1" })]);
  });
});
