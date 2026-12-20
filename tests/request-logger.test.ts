import { describe, expect, it } from "vitest";
import { createLoggedApp } from "./request-logger.utils";
import { captureTelemetry } from "./telemetry.utils";

captureTelemetry();
const { send } = createLoggedApp();

describe("requestLogger", () => {
  it("log one line with the request and the response", async () => {
    const lines = await send("/ok");

    expect(lines).toEqual([
      expect.objectContaining({
        level: "info",
        message: "POST /ok 200",
        method: "POST",
        path: "/ok",
        httpStatus: 200,
        durationMs: expect.any(Number),
        requestId: expect.any(String),
      }),
    ]);
  });

  it("log a returned error status as a warning", async () => {
    expect(await send("/denied")).toEqual([expect.objectContaining({ level: "warn", httpStatus: 401 })]);
  });

  it("log an unknown route", async () => {
    expect(await send("/missing")).toEqual([expect.objectContaining({ level: "warn", httpStatus: 404 })]);
  });

  it("log a thrown server error without the query values", async () => {
    const lines = await send("/broken");

    expect(lines).toEqual([
      expect.objectContaining({ level: "error", httpStatus: 500, errorMessage: "relation does not exist" }),
    ]);
    expect(JSON.stringify(lines)).not.toContain("secret-param");
  });

  it("log the conversation of the request", async () => {
    expect(await send("/tagged")).toEqual([expect.objectContaining({ conversationId: "conversation-1" })]);
  });

  it("log the response of a failed request", async () => {
    expect(await send("/denied")).toEqual([expect.objectContaining({ responseBody: '{"error":"no"}' })]);
  });

  it("leave out the headers and the query string", async () => {
    const lines = await send("/ok?token=in-query", {
      method: "POST",
      headers: { authorization: "in-header" },
      body: "in-body",
    });

    expect(JSON.stringify(lines)).not.toMatch(/in-query|in-header|in-body/);
  });
});
