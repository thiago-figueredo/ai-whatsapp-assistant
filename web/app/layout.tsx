import type { Metadata } from "next";
import { DM_Sans, Space_Grotesk } from "next/font/google";
import { ChatProvider } from "@/components/chat/chat-provider";
import { PRODUCT } from "@/lib/product";
import "./globals.css";

const heading = Space_Grotesk({ subsets: ["latin"], variable: "--font-space-grotesk" });
const text = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans" });

export const metadata: Metadata = {
  title: { default: `${PRODUCT}: AI customer service that knows when to bring in your team`, template: `%s | ${PRODUCT}` },
  description: "An AI assistant that answers from your policies and hands over to your team. A portfolio project with a fictional store.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Browser extensions add attributes to this tag before React starts. This covers only the tag itself.
    <html lang="en" className={`${heading.variable} ${text.variable}`} suppressHydrationWarning>
      <body>
        <ChatProvider>{children}</ChatProvider>
      </body>
    </html>
  );
}
