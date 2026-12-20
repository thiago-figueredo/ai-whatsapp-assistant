import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { UnitOfWork } from "../db/repositories/unit-of-work";
import { logger } from "../lib/logger";
import { MessageStatusService } from "../services/message-status.service";
import { crashHandler } from "../utils/crash-logger.utils";
import { captureLogs } from "./flow-logs.utils";
import { createLoggedApp } from "./request-logger.utils";

const noReply = { run: () => Promise.resolve(undefined) } as unknown as UnitOfWork;

describe("logs that must not be lost", () => {
  it("writes the delivery status as text in its own field", async () => {
    const logs = captureLogs();

    await new MessageStatusService(noReply).processStatuses([
      { channelExternalId: "PNID", externalId: "wamid.1", status: "read", errorCode: null },
    ]);

    const fields = logs.fieldsOf("Delivery status received");
    expect(fields).toMatchObject({ deliveryStatus: "read", waMessageId: "wamid.1" });
    expect(fields).not.toHaveProperty("status");
  });

  it("writes the request status as a number and the response as text", async () => {
    const [line] = await createLoggedApp().send("/denied");

    expect(line).toMatchObject({ httpStatus: 401, responseBody: '{"error":"no"}' });
    expect(line).not.toHaveProperty("status");
  });

  it("sends the logs before a crash stops the process", async () => {
    const order: string[] = [];
    vi.spyOn(logger, "fatal").mockImplementation(() => void order.push("log"));

    await crashHandler(logger, "uncaughtException", async () => void order.push("flush"), () => void order.push("exit"))(
      new Error("boom"),
    );

    expect(order).toEqual(["log", "flush", "exit"]);
  });

  it("indexes the long fields as searchable text", () => {
    const template = JSON.parse(readFileSync("observability/logs-template.json", "utf8"));
    const fields = template.mappings.properties.attributes.properties;

    for (const name of ["webhookBody", "responseBody", "errorMessage", "errorStack", "errorResponse", "query"]) {
      expect(fields[name]).toEqual({ type: "text" });
    }
  });
});
