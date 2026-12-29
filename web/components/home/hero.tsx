import Link from "next/link";
import { PrivacyLine } from "@/components/privacy-dialog";
import { Button } from "@/components/ui/button";
import type { Contact } from "@/lib/contact";
import { DEMO_BUSINESS, PRODUCT } from "@/lib/product";
import { AskBox } from "./ask-box";
import { ContactIcons } from "./contact-links";
import { NewChatLink } from "./demo-buttons";
import { HeroConversation } from "./hero-conversation";

const navLink = "py-2.5 text-soft transition-colors hover:text-ink";

export function TopBar({ contact }: { contact: Contact }) {
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-paper/92 backdrop-blur-sm">
      <div className="mx-auto flex h-18 w-full max-w-[1240px] items-center gap-x-6 px-4 wide:px-8">
        <Link href="/" className="font-heading text-lg font-bold tracking-[-0.04em]">
          {PRODUCT}
        </Link>
        <nav aria-label="Main" className="ml-auto flex items-center gap-x-6 text-sm wide:text-base">
          <a href="#how" className={navLink}>
            How it works
          </a>
          <a href="#about" className={navLink}>
            About
          </a>
        </nav>
        <ContactIcons contact={contact} className="max-wide:hidden" />
        <Button asChild className="max-wide:hidden">
          <NewChatLink>Try the demo</NewChatLink>
        </Button>
      </div>
    </header>
  );
}

export function Hero() {
  return (
    <div className="mx-auto grid w-full max-w-[1240px] items-center gap-12 px-4 pt-12 pb-20 wide:min-h-[calc(100dvh-72px)] wide:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] wide:gap-16 wide:px-8 wide:py-10">
      <div className="grid gap-6">
        <h1 className="text-2xl wide:text-3xl">AI customer service that knows when to bring in your team</h1>
        <p className="max-w-[52ch] text-lg leading-normal text-soft">
          {PRODUCT} answers from your policies and collects the details your team needs. Try it as a customer of {DEMO_BUSINESS}, our fictional store.
        </p>
        <div className="mt-2 grid gap-3">
          <AskBox />
          <PrivacyLine />
        </div>
      </div>
      <HeroConversation />
    </div>
  );
}
