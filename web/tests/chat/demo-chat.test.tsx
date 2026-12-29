import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DailyLimitError } from "@/lib/chat/chat-client";
import { handover, log, messageBox, mugReply, renderChat, sendButton } from "./chat.utils";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const nextRead = { timeout: 2500 };

describe("demo chat", () => {
  it("shows the sent message at once, then the reply", async () => {
    const { user, answer } = renderChat();
    await user.type(messageBox(), "My mug is broken{Enter}");
    expect(within(log()).getByText("My mug is broken")).toBeVisible();
    expect(within(log()).getByText("Working")).toBeVisible();
    expect(messageBox()).toHaveValue("");

    answer(mugReply);
    expect(await within(log()).findByText(/What's your order number/, {}, nextRead)).toBeVisible();
    expect(screen.queryByText("Working")).not.toBeInTheDocument();
  });

  it("keeps the same message box, with its focus, when the chat starts", async () => {
    const { user } = renderChat();
    const box = messageBox();
    await user.type(box, "Hi{Enter}");
    await waitFor(log);
    expect(messageBox()).toBe(box);
    expect(box).toHaveFocus();
  });

  it("adds a new line with Shift and Enter, and does not send an empty message", async () => {
    const { user, client } = renderChat();
    await user.type(messageBox(), "One{Shift>}{Enter}{/Shift}Two");
    expect(messageBox()).toHaveValue("One\nTwo");
    await user.clear(messageBox());
    await user.type(messageBox(), "   {Enter}");
    expect(client.sendMessage).not.toHaveBeenCalled();
  });

  it("sends a second message while a reply is in progress", async () => {
    const { user, client } = renderChat();
    await user.type(messageBox(), "Hi{Enter}");
    await user.type(messageBox(), "My order came today{Enter}");
    await waitFor(() => expect(client.sendMessage).toHaveBeenCalledTimes(2));
    expect(client.startConversation).toHaveBeenCalledTimes(1);
    expect(within(log()).getAllByText("Working")).toHaveLength(1);
  });

  it("counts from 400 characters and does not send more than 500", async () => {
    const { user, client } = renderChat();
    fireEvent.change(messageBox(), { target: { value: "a".repeat(399) } });
    expect(screen.queryByText("399 of 500")).not.toBeInTheDocument();
    fireEvent.change(messageBox(), { target: { value: "a".repeat(400) } });
    expect(screen.getByText("400 of 500")).toBeVisible();
    fireEvent.change(messageBox(), { target: { value: "a".repeat(501) } });
    expect(screen.getByText("Your message is too long. Shorten it to send.")).toBeVisible();
    expect(messageBox()).toBeInvalid();
    expect(sendButton()).toHaveAttribute("aria-disabled", "true");
    await user.click(sendButton());
    expect(client.sendMessage).not.toHaveBeenCalled();
    expect(messageBox()).toHaveFocus();
  });

  it("keeps a message that could not be sent, and sends it again with the same id", async () => {
    const { user, client } = renderChat();
    client.sendMessage.mockRejectedValueOnce(new Error("offline"));
    await user.type(messageBox(), "Hi{Enter}");
    expect(await screen.findByText("We couldn't get a reply.")).toBeVisible();
    expect(within(log()).getByText("Hi")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(client.sendMessage).toHaveBeenCalledTimes(2));
    const [first, second] = client.sendMessage.mock.calls;
    expect(second[1]).toEqual(first[1]);
    expect(await screen.findByText("Working")).toBeVisible();
  });

  it("asks for the reply again when the reply failed", async () => {
    const { user, client, failReply } = renderChat();
    await user.type(messageBox(), "Hi{Enter}");
    failReply();
    await user.click(await screen.findByRole("button", { name: "Try again" }, nextRead));
    expect(client.retryReply).toHaveBeenCalledWith("conversation-1");
    expect(client.sendMessage).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Working")).toBeVisible();
  });

  it("says when a reply takes longer than usual", () => {
    vi.useFakeTimers();
    renderChat();
    fireEvent.change(messageBox(), { target: { value: "Hi" } });
    fireEvent.click(sendButton());
    act(() => void vi.advanceTimersByTime(10_000));
    expect(screen.getByText(/taking longer than usual/)).toBeVisible();
    vi.useRealTimers();
  });

  it("shows the handover with the summary and a way to start again", async () => {
    const { user, answer } = renderChat();
    await user.type(messageBox(), "Hi{Enter}");
    answer(mugReply, handover);
    expect(await screen.findByText("Handed over to the Cartwell team", {}, nextRead)).toBeVisible();
    expect(screen.getByText("Talk to someone")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Start a new chat" }));
    expect(screen.getByRole("heading", { name: "Hi, how can we help?" })).toBeVisible();
    expect(messageBox()).toHaveFocus();
  });

  it("opens the steps of one reply, or of all replies with the switch", async () => {
    const { user, answer } = renderChat();
    await user.type(messageBox(), "Hi{Enter}");
    answer(mugReply);
    const finished = await screen.findByRole("button", { name: /Finished/ }, nextRead);
    expect(finished).toHaveAttribute("aria-expanded", "false");
    await user.click(finished);
    expect(screen.getByRole("button", { name: /Understood the message: Return request/ })).toBeVisible();
    expect(screen.queryByText("Tokens")).not.toBeInTheDocument();

    await user.click(screen.getByRole("switch", { name: "Show steps" }));
    expect(screen.getByText("Tokens")).toBeVisible();
    expect(screen.getByText("Workflow:")).toBeVisible();
    expect(location.hash).toBe("#debug");
    await user.click(screen.getByRole("switch", { name: "Show steps" }));
    expect(finished).toHaveAttribute("aria-expanded", "false");
    expect(location.hash).toBe("");
  });

  it("opens with the steps on from #debug", () => {
    history.replaceState(null, "", "/#debug");
    renderChat();
    expect(screen.getByRole("switch", { name: "Show steps" })).toBeChecked();
  });

  it("offers recorded conversations when a message reaches the daily limit", async () => {
    const { user, client } = renderChat();
    client.startConversation.mockRejectedValueOnce(new DailyLimitError());
    await user.type(messageBox(), "Hi{Enter}");
    expect(await screen.findByText("You've reached today's demo limit")).toBeVisible();
    expect(screen.queryByText("We couldn't get a reply.")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "My mug arrived broken" }));
    expect(await screen.findByText("Recorded")).toBeVisible();
    expect(await within(log()).findByText(/What's your order number/)).toBeVisible();
    expect(client.openRecording).toHaveBeenCalledWith("broken-mug");
  });

  it("keeps the chats of the visit after a reload, and keeps a draft for each chat", async () => {
    const { user, client, unmount } = renderChat();
    await user.type(messageBox(), "First chat{Enter}");
    await waitFor(() => expect(client.sendMessage).toHaveBeenCalled());
    await user.type(messageBox(), "not sent yet");
    await user.click(screen.getByRole("button", { name: "New chat" }));
    expect(messageBox()).toHaveValue("");
    await user.click(screen.getByRole("button", { name: "First chat" }));
    expect(messageBox()).toHaveValue("not sent yet");

    unmount();
    renderChat();
    expect(await screen.findByRole("button", { name: "First chat", current: true })).toBeVisible();
  });

  it("marks the chat as a sample", () => {
    renderChat();
    expect(screen.getByText("Sample")).toBeVisible();
  });

  it("logs why a message was not sent, without its text", async () => {
    const { user, client } = renderChat();
    client.sendMessage.mockRejectedValueOnce(new Error("offline"));
    await user.type(messageBox(), "secret words{Enter}");
    await screen.findByText("We couldn't get a reply.");
    expect(console.info).toHaveBeenCalledWith("[chat] message not sent", expect.objectContaining({ reason: "offline" }));
    expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toContain("secret words");
  });
});
