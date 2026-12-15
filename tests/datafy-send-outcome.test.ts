import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DatafyProvider } from "../src/whatsapp/datafy.provider";
import { SendOutcomeUnknownError } from "../src/whatsapp/provider";

const props = { phoneNumberId: "PNID", token: "t", to: "5599", body: "hi" };
let mode: "drop" | "empty" | "error" = "drop";
let baseUrl: string;

const server = createServer((request, response) => {
  if (mode === "drop") return request.socket.destroy();
  response.writeHead(mode === "empty" ? 200 : 500, { "content-type": "application/json" });
  response.end("{}");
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

  it("reports a plain error when Datafy refuses the message", async () => {
    mode = "error";
    const error = await send().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(SendOutcomeUnknownError);
  });
});
