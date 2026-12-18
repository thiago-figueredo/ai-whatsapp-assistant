import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DatafyProvider } from "../src/whatsapp/datafy.provider";
import { SendOutcomeUnknownError } from "../src/whatsapp/provider";
import { SendErrorKind, SendFailedError } from "../src/whatsapp/send-error";

const props = { phoneNumberId: "PNID", token: "t", to: "5599", body: "hi" };
let mode: "drop" | "empty" | "error" = "drop";
let reply: { status: number; body: unknown } = { status: 500, body: {} };
let baseUrl: string;

const server = createServer((request, response) => {
  if (mode === "drop") return request.socket.destroy();
  const status = mode === "empty" ? 200 : reply.status;
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(mode === "empty" ? {} : reply.body));
});

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, resolve));
  baseUrl = `http://localhost:${(server.address() as AddressInfo).port}/v1`;
});
afterAll(() => server.close());

const send = () => new DatafyProvider({ baseUrl, webhookSecret: "x" }).sendText(props);

describe("DatafyProvider.sendText outcome", () => {
  it("reports an unknown outcome when the connection drops", async () => {
    mode = "drop";
    await expect(send()).rejects.toBeInstanceOf(SendOutcomeUnknownError);
  });

  it("reports an unknown outcome when a 200 answer has no message id", async () => {
    mode = "empty";
    await expect(send()).rejects.toBeInstanceOf(SendOutcomeUnknownError);
  });

  it.each([
    [500, {}, SendErrorKind.OutcomeUnknown, "500"],
    [502, "<html>Bad gateway</html>", SendErrorKind.OutcomeUnknown, "502"],
    [504, {}, SendErrorKind.OutcomeUnknown, "504"],
    [503, {}, SendErrorKind.Transient, "503"],
    [500, { error: { code: 131016, message: "(#131016) Service unavailable" } }, SendErrorKind.Transient, "131016"],
    [400, { error: { code: 131047, message: "(#131047) Re-engagement" } }, SendErrorKind.WindowClosed, "131047"],
    [401, { statusCode: 401, message: "Token invalido." }, SendErrorKind.ChannelBlocked, "401"],
    [409, { statusCode: 409, message: "Canal pausado." }, SendErrorKind.ChannelBlocked, "409"],
    [400, { error: { code: 131026, message: "(#131026) Undeliverable" } }, SendErrorKind.RecipientUnreachable, "131026"],
  ])("throws a classified error for status %i", async (status, body, kind, code) => {
    mode = "error";
    reply = { status, body };
    const error = await send().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SendFailedError);
    expect((error as SendFailedError).classification.kind).toBe(kind);
    expect((error as SendFailedError).code).toBe(code);
  });

  it("reads the wait time of a Datafy rate limit", async () => {
    mode = "error";
    reply = { status: 429, body: { statusCode: 429, message: "Rate limit excedido (60 req/min). Tente novamente em 12s." } };
    const error = (await send().catch((e: unknown) => e)) as SendFailedError;
    expect(error.classification).toMatchObject({ kind: SendErrorKind.RateLimited, retryAfterMs: 12_000 });
  });

  it("refuses a text over 4096 characters without a request", async () => {
    mode = "drop";
    const error = await new DatafyProvider({ baseUrl, webhookSecret: "x" })
      .sendText({ ...props, body: "a".repeat(4097) })
      .catch((e: unknown) => e);
    expect((error as SendFailedError).classification.kind).toBe(SendErrorKind.InvalidRequest);
  });
});
