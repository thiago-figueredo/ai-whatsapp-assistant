import Link from "next/link";
import { PrivacyDialog } from "@/components/privacy-dialog";
import type { Contact } from "@/lib/contact";
import { DEMO_BUSINESS, PRODUCT } from "@/lib/product";
import { ContactLinks } from "./contact-links";
import { NewChatLink } from "./demo-buttons";

const link = "inline-block py-2.5 text-soft transition-colors hover:text-ink";

export function Footer({ contact }: { contact: Contact }) {
  return (
    <footer id="about" className="mx-auto w-full max-w-[1240px] scroll-mt-18 px-4 wide:px-8">
      <div className="flex flex-wrap items-center justify-between gap-x-16 gap-y-6 border-t border-ink py-12">
        <p className="max-w-[24ch] font-heading text-[26px] text-balance leading-[1.1] font-bold tracking-[-0.03em]">Designed and built by Thiago Figueredo, AI engineer.</p>
        <ContactLinks contact={contact} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-line pt-4">
        <Link href="/" className="font-heading font-bold tracking-[-0.04em]">
          {PRODUCT}
        </Link>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6">
          <a href="#how" className={link}>
            How it works
          </a>
          <a href="#handover" className={link}>
            Team handover
          </a>
          <NewChatLink className={link}>Try the demo</NewChatLink>
        </nav>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 pt-3 pb-8 text-sm text-soft">
        <p>
          © 2026 Thiago Figueredo. {PRODUCT} is a portfolio project, and {DEMO_BUSINESS} is a fictional store.
        </p>
        <PrivacyDialog className="text-sm" />
      </div>
    </footer>
  );
}
