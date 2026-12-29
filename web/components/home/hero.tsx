import Link from "next/link";
import { PrivacyLine } from "@/components/privacy-dialog";
import { Button } from "@/components/ui/button";
import { DEMO_BUSINESS, PRODUCT } from "@/lib/product";
import { AskBox } from "./ask-box";
import { NewChatLink } from "./demo-buttons";

export function TopBar() {
  return (
    <header className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center gap-x-6 gap-y-1 px-4 py-4 wide:px-8">
      <Link href="/" className="text-lg font-bold tracking-[-0.02em]">
        {PRODUCT}
      </Link>
      <nav aria-label="Main" className="flex items-center gap-x-6 max-wide:w-full wide:ml-auto">
        <a href="#how" className="py-2.5 hover:underline">
          How it works
        </a>
        <a href="#about" className="py-2.5 hover:underline">
          About
        </a>
        <Button asChild variant="outline" className="max-wide:hidden">
          <NewChatLink>Try the demo</NewChatLink>
        </Button>
      </nav>
    </header>
  );
}

export function Hero() {
  return (
    <div className="mx-auto grid w-full max-w-[1200px] gap-6 px-4 pt-8 pb-16 wide:grid-cols-[minmax(0,1fr)_280px] wide:gap-x-16 wide:gap-y-8 wide:px-8 wide:py-24">
      <h1 className="max-w-[18ch] text-2xl leading-[1.05] tracking-[-0.025em] wide:col-span-full wide:text-3xl">
        AI customer service that knows when to bring in your team
      </h1>
      <p className="text-soft wide:order-1">
        {PRODUCT} answers from your policies and collects the details your team needs. Try it as a customer of {DEMO_BUSINESS}, our fictional store.
      </p>
      <div className="grid content-start gap-3">
        <AskBox />
        <PrivacyLine />
      </div>
    </div>
  );
}
