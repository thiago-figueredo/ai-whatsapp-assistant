import { inspect } from "node:util";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DatafyProvider } from "../src/whatsapp/datafy.provider";
import {
  businessPhone,
  createFakeDatafy,
  echoMessage,
  metadata,
  SECRET,
  signedRequest,
  statusEvent,
  textMessage,
  webhook,
} from "./webhook.utils";

const fakeDatafy = createFakeDatafy();
let provider: DatafyProvider;

beforeAll(async () => {
  const baseUrl = await fakeDatafy.listen();
  provider = new DatafyProvider({ baseUrl, webhookSecret: SECRET });
});

afterAll(() => fakeDatafy.close());
beforeEach(() => fakeDatafy.reset());

async function verify(payload: unknown, options?: Parameters<typeof signedRequest>[1]) {
  const request = signedRequest(payload, options);
  const rawBody = await request.text();
  return provider.signatureFailure({ rawBody, headers: Object.fromEntries(request.headers) });
}

describe("verifySignature", () => {
  it("accepts a signed request", async () => {
    expect(await verify(textMessage)).toBeUndefined();
  });

  it.each([
    ["a wrong secret", { secret: "wrong" }, "signature_mismatch"],
    ["an old timestamp", { ageSeconds: 600 }, "expired_timestamp"],
    ["a changed body", { sentBody: "{}" }, "signature_mismatch"],
  ])("rejects %s", async (_, options, failure) => {
    expect(await verify(textMessage, options)).toBe(failure);
  });

  it("rejects a request without headers", () => {
    expect(provider.signatureFailure({ rawBody: "{}", headers: {} })).toBe("missing_signature");
  });
});

describe("parseWebhook", () => {
  const parse = (payload: unknown) => provider.parseWebhook(JSON.stringify(payload));

  it("normalizes a customer text message", () => {
    expect(parse(textMessage)).toEqual([
      {
        sender: "customer",
        channelExternalId: "PNID",
        externalId: "wamid.1",
        customerId: "5599",
        fromPhone: "5599",
        toPhone: metadata.display_phone_number,
        body: "oi",
      },
    ]);
  });

  it("uses from_user_id as the customer id when it exists", () => {
    const [event] = parse(
      webhook({
        metadata,
        messages: [{ from: "5599", from_user_id: "BSUID.1", id: "w", type: "text", text: { body: "a" } }],
      }),
    );

    expect(event).toMatchObject({ customerId: "BSUID.1", fromPhone: "5599" });
  });

  it("normalizes a team echo with the customer id from to", () => {
    expect(parse(echoMessage)).toEqual([
      {
        sender: "team",
        channelExternalId: "PNID",
        externalId: "wamid.echo",
        customerId: "5599",
        fromPhone: businessPhone,
        toPhone: "5599",
        body: "ola, aqui e a equipe",
      },
    ]);
  });

  it("takes the customer id of an echo from to_user_id when it exists", () => {
    const [event] = parse(
      webhook({
        metadata,
        message_echoes: [
          { from: businessPhone, to_user_id: "BSUID.2", id: "w", type: "text", text: { body: "a" } },
        ],
      }),
    );

    expect(event).toMatchObject({ sender: "team", customerId: "BSUID.2", toPhone: null });
  });

  it.each([
    ["image", { image: { id: "1" } }],
    ["audio", { audio: { id: "1" } }],
  ])("turns %s into a marker", (type, content) => {
    const [event] = parse(
      webhook({ metadata, messages: [{ from: "1", id: "w", type, ...content }] }),
    );

    expect(event.body).toBe(`[${type}]`);
  });

  it("turns a non-text echo into a marker", () => {
    const [event] = parse(
      webhook({
        metadata,
        message_echoes: [{ from: businessPhone, to: "1", id: "w", type: "image", image: {} }],
      }),
    );

    expect(event).toMatchObject({ sender: "team", body: "[image]" });
  });

  it("reads many messages and echoes of one call", () => {
    const events = parse({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            { value: { metadata, messages: [{ from: "1", id: "a", type: "text", text: { body: "x" } }] } },
            { value: { metadata, message_echoes: [{ from: "9", to: "1", id: "b", type: "text", text: { body: "y" } }] } },
          ],
        },
      ],
    });

    expect(events.map((event) => [event.sender, event.externalId])).toEqual([
      ["customer", "a"],
      ["team", "b"],
    ]);
  });

  it.each([
    ["a status event", { metadata, statuses: [{}] }],
    ["an account event", { event: "APPROVED" }],
    ["a text message without metadata", { messages: [{ from: "1", id: "2", type: "text", text: { body: "a" } }] }],
  ])("ignores %s", (_, value) => {
    expect(parse(webhook(value))).toEqual([]);
  });

  it.each([
    ["text that is not JSON", "nope"],
    ["JSON that is not a webhook", '{"a":1}'],
  ])("throws for %s", (_, rawBody) => {
    expect(() => provider.parseWebhook(rawBody)).toThrow("Invalid webhook body");
  });
});

describe("sendText", () => {
  const send = () =>
    provider.sendText({ phoneNumberId: "PNID", token: "sk_channel", to: "5599", body: "ola" });

  it("sends the text with the token of the channel and returns the wamid", async () => {
    expect(await send()).toEqual({ externalId: fakeDatafy.sentWamid, httpStatus: 200 });

    const [sent] = fakeDatafy.requests;
    expect(sent.path).toBe("/v1/PNID/messages");
    expect(sent.authorization).toBe("Bearer sk_channel");
    expect(JSON.parse(sent.body)).toMatchObject({ to: "5599", type: "text", text: { body: "ola" } });
  });

  it("does not expose the token in an error", async () => {
    fakeDatafy.status = 401;

    const error: Error = await send().then(
      () => expect.fail("sendText did not fail"),
      (reason) => reason,
    );

    expect(error.message).toMatch(/^Send failed \(CHANNEL_BLOCKED, 401\)/);
    expect(inspect(error)).not.toContain("sk_channel");
  });

  it("fails when the response has no wamid", async () => {
    fakeDatafy.responseBody = {};

    await expect(send()).rejects.toThrow("Datafy response has no message id");
  });
});

describe("parseStatuses", () => {
  it.each(["sent", "delivered", "read"] as const)("reads a %s status", (status) => {
    expect(provider.parseStatuses(JSON.stringify(statusEvent(status)))).toEqual([
      { channelExternalId: "PNID", externalId: "wamid.sent", status, errorCode: null },
    ]);
  });

  it("reads the error code of a failed status", () => {
    expect(provider.parseStatuses(JSON.stringify(statusEvent("failed")))).toEqual([
      { channelExternalId: "PNID", externalId: "wamid.sent", status: "failed", errorCode: "131047" },
    ]);
  });

  it("does not read a status as a message", () => {
    expect(provider.parseWebhook(JSON.stringify(statusEvent("sent")))).toEqual([]);
  });

  it("reads no status from a customer message", () => {
    expect(provider.parseStatuses(JSON.stringify(textMessage))).toEqual([]);
  });
});
