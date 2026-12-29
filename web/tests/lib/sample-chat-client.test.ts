import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSampleChatClient, SAMPLE_REPLY_MS } from "@/lib/chat/sample-chat-client";
import { suggestedQuestions } from "@/lib/chat/suggested-questions";

describe("sample chat client", () => {
  const [mug] = suggestedQuestions;
  let client: ReturnType<typeof createSampleChatClient>;

  beforeEach(() => {
    vi.useFakeTimers();
    client = createSampleChatClient(() => sessionStorage);
    return () => vi.useRealTimers();
  });

  it("does not reply in the same call: the reply comes in a later read", async () => {
    const id = await client.startConversation();
    await client.sendMessage(id, { id: "m1", text: mug.text });
    expect(await client.readConversation(id)).toMatchObject({ reply: "working", messages: [{ id: "m1" }] });

    vi.advanceTimersByTime(SAMPLE_REPLY_MS);
    const { reply, messages, state } = await client.readConversation(id);
    expect(reply).toBe("none");
    expect(messages).toHaveLength(2);
    expect(messages[1]).toMatchObject({ author: "assistant", text: expect.stringContaining("order number") });
    expect(state.collected).toBe("2 of 3");
  });

  it("gives an honest reply without steps to the visitor's own words", async () => {
    const id = await client.startConversation();
    await client.sendMessage(id, { id: "m1", text: "Do you ship to Canada?" });
    vi.advanceTimersByTime(SAMPLE_REPLY_MS);
    const reply = (await client.readConversation(id)).messages[1];
    expect(reply).toMatchObject({ text: expect.stringContaining("sample version"), offersQuestions: true });
    expect(reply).not.toHaveProperty("steps");
  });

  it("answers messages that arrive before the reply with one reply", async () => {
    const id = await client.startConversation();
    await client.sendMessage(id, { id: "m1", text: "Hi" });
    vi.advanceTimersByTime(SAMPLE_REPLY_MS / 2);
    await client.sendMessage(id, { id: "m2", text: "My order came today" });
    vi.advanceTimersByTime(SAMPLE_REPLY_MS / 2);
    expect((await client.readConversation(id)).reply).toBe("working");
    vi.advanceTimersByTime(SAMPLE_REPLY_MS / 2);
    expect((await client.readConversation(id)).messages.map((m) => m.author)).toEqual(["visitor", "visitor", "assistant"]);
  });

  it("saves a message once when it is sent again", async () => {
    const id = await client.startConversation();
    await client.sendMessage(id, { id: "m1", text: "Hi" });
    await client.sendMessage(id, { id: "m1", text: "Hi" });
    expect((await client.readConversation(id)).messages).toHaveLength(1);
  });

  it("keeps the conversation after a reload", async () => {
    const id = await client.startConversation();
    await client.sendMessage(id, { id: "m1", text: "Hi" });
    const afterReload = createSampleChatClient(() => sessionStorage);
    expect((await afterReload.readConversation(id)).messages).toMatchObject([{ id: "m1", text: "Hi" }]);
  });

  it("opens a complete recorded conversation", async () => {
    const id = await client.openRecording(mug.id);
    expect(await client.readConversation(id)).toMatchObject({ reply: "none", messages: [{ author: "visitor" }, { author: "assistant" }] });
  });
});
