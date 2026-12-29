import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChatProvider } from "@/components/chat/chat-provider";
import { DemoChat } from "@/components/chat/demo-chat";
import { AskBox } from "@/components/home/ask-box";
import { SeeStepsButton } from "@/components/home/demo-buttons";
import { createFakeClient, log, messageBox } from "../chat/chat.utils";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, prefetch: vi.fn() }) }));

describe("start from the home page", () => {
  beforeEach(() => push.mockClear());

  function renderHome() {
    const { client } = createFakeClient();
    const page = (content: React.ReactNode) => <ChatProvider client={client}>{content}</ChatProvider>;
    const { rerender } = render(page(<><AskBox /><SeeStepsButton /></>));
    return { client, user: userEvent.setup(), goToDemo: () => rerender(page(<DemoChat />)) };
  }

  it("opens the demo with the message already sent, once", async () => {
    const { client, user, goToDemo } = renderHome();
    await user.type(messageBox(), "Where do you deliver?{Enter}");
    expect(push).toHaveBeenCalledWith("/demo");
    goToDemo();
    expect(log()).toHaveTextContent("Where do you deliver?");
    await waitFor(() => expect(client.sendMessage).toHaveBeenCalledTimes(1));
  });

  it("starts a chat with a suggested question", async () => {
    const { user, goToDemo } = renderHome();
    await user.click(screen.getByRole("button", { name: "My mug arrived broken" }));
    goToDemo();
    expect(log()).toHaveTextContent("Can I get my money back?");
  });

  it("opens the demo with the steps on", async () => {
    const { user } = renderHome();
    await user.click(screen.getByRole("button", { name: "See it in the demo" }));
    expect(push).toHaveBeenCalledWith("/demo#debug");
  });
});
