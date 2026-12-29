import type { Metadata } from "next";
import { DemoChat } from "@/components/chat/demo-chat";

export const metadata: Metadata = { title: "Demo chat" };

export default function DemoPage() {
  return <DemoChat />;
}
