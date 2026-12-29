import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { logger } from "../lib/logger";
import { DatafyProvider } from "../src/whatsapp/datafy.provider";
import { createFakeDatafy, SECRET } from "./webhook.utils";
import { tapMessage, titles } from "./whatsapp-options.utils";

const fakeDatafy = createFakeDatafy();
let provider: DatafyProvider;

beforeAll(async () => {
  provider = new DatafyProvider({ baseUrl: await fakeDatafy.listen(), webhookSecret: SECRET });
});
afterAll(() => fakeDatafy.close());
beforeEach(() => {
  fakeDatafy.reset();
  vi.spyOn(logger, "info").mockImplementation(() => {});
});

const send = async (options: string[], body = "How can I help?") => {
  await provider.sendText({ phoneNumberId: "PNID", token: "t", to: "5599", body, options });
  return JSON.parse(fakeDatafy.requests[0]!.body);
};

describe("sendText with options", () => {
  it("sends up to 3 options as reply buttons", async () => {
    expect(await send(["Price", "Question"])).toMatchObject({
      to: "5599",
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: "How can I help?" },
        action: {
          buttons: [
            { type: "reply", reply: { id: "option-1", title: "Price" } },
            { type: "reply", reply: { id: "option-2", title: "Question" } },
          ],
        },
      },
    });
  });

  it.each([
    ["4 options", titles(4)],
    ["a title that is too long for a button", ["A title with 22 chars!"]],
  ])("sends %s as a list", async (_, options) => {
    const { interactive } = await send(options);

    expect(interactive.type).toBe("list");
    expect(interactive.action.sections[0].rows).toEqual(
      options.map((title, i) => ({ id: `option-${i + 1}`, title })),
    );
  });

  it.each([
    ["more than 10 options", titles(11), "Pick"],
    ["a title over 24 characters", ["This title is far too long to tap"], "Pick"],
    ["two equal titles", ["Price", "Price"], "Pick"],
  ])("writes %s as numbered text", async (_, options, body) => {
    const sent = await send(options, body);

    expect(sent.type).toBe("text");
    expect(sent.text.body).toBe(`${body}\n\n${options.map((o, i) => `${i + 1}. ${o}`).join("\n")}`);
  });

  it("sends a body over the button limit as a list", async () => {
    expect((await send(["Price"], "a".repeat(1025))).interactive.type).toBe("list");
  });

  it("does not send numbered text over the text limit", async () => {
    await expect(send(titles(11), "a".repeat(4090))).rejects.toThrow("text_too_long");
    expect(fakeDatafy.requests).toHaveLength(0);
  });

  it("sends plain text without options", async () => {
    expect(await send([])).toMatchObject({ type: "text", text: { body: "How can I help?" } });
  });
});

describe("parseWebhook with a tap", () => {
  it.each([
    ["button", { type: "button_reply", button_reply: { id: "option-1", title: "Price" } }],
    ["list row", { type: "list_reply", list_reply: { id: "option-1", title: "Price" } }],
  ])("reads the title of a %s as the message", (_, interactive) => {
    const [event] = provider.parseWebhook(JSON.stringify(tapMessage(interactive)));

    expect(event!.body).toBe("Price");
  });

  it("drops another interactive message and logs why", () => {
    const warn = vi.spyOn(logger, "warn").mockImplementation(() => {});

    const events = provider.parseWebhook(JSON.stringify(tapMessage({ type: "nfm_reply" })));

    expect(events).toEqual([]);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ event: "webhook.item_dropped", reason: "the message type interactive is not text" }),
      expect.any(String),
    );
  });
});
