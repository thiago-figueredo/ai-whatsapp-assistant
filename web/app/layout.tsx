import type { Metadata } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import { ChatProvider } from "@/components/chat/chat-provider";
import { PRODUCT } from "@/lib/product";
import "./globals.css";

const font = Schibsted_Grotesk({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-schibsted" });

export const metadata: Metadata = {
  title: { default: `${PRODUCT}: AI customer service that knows when to bring in your team`, template: `%s | ${PRODUCT}` },
  description: "An AI assistant that answers from your policies and hands over to your team. A portfolio project with a fictional store.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Browser extensions add attributes to this tag before React starts. This covers only the tag itself.
    <html lang="en" className={font.variable} suppressHydrationWarning>
      <body>
        <ChatProvider>{children}</ChatProvider>
      </body>
    </html>
  );
}
