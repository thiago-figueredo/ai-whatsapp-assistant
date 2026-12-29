import Link from "next/link";
import { PrivacyDialog } from "@/components/privacy-dialog";
import { readContact } from "@/lib/contact";
import { DEMO_BUSINESS, PRODUCT } from "@/lib/product";
import { ContactLinks } from "./contact-links";
import { NewChatLink } from "./demo-buttons";

const link = "inline-block py-1.5 hover:underline";

export function Footer() {
  return (
    <footer id="about" className="bg-night text-night-ink [--ring:var(--night-ink)]">
      <div className="mx-auto w-full max-w-[1200px] px-4 pt-16 pb-6 wide:px-8">
        <div className="grid gap-16 wide:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="grid max-w-[44ch] content-start justify-items-start gap-4 text-pretty text-night-soft">
            <Link href="/" className="text-lg font-bold tracking-[-0.02em] text-night-ink">
              {PRODUCT}
            </Link>
            <p>AI customer service that answers from your policies and brings in your team at the right moment.</p>
            <p>Designed and built by Thiago Figueredo, AI engineer.</p>
          </div>
          <div className="flex flex-wrap gap-x-16 gap-y-6 wide:justify-end">
            <nav aria-label="Footer">
              <h3 className="mb-2 text-sm font-normal text-night-soft">Product</h3>
              <ul>
                <li>
                  <a href="#how" className={link}>
                    How it works
                  </a>
                </li>
                <li>
                  <a href="#handover" className={link}>
                    Team handover
                  </a>
                </li>
                <li>
                  <NewChatLink className={link}>Try the demo</NewChatLink>
                </li>
              </ul>
            </nav>
            <ContactLinks contact={readContact()} />
          </div>
        </div>
        <div className="mt-16 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-night-line pt-4 text-sm text-night-soft">
          <p>
            © 2026 Thiago Figueredo. {PRODUCT} is a portfolio project, and {DEMO_BUSINESS} is a fictional store.
          </p>
          <PrivacyDialog className="text-night-ink" />
        </div>
      </div>
    </footer>
  );
}
