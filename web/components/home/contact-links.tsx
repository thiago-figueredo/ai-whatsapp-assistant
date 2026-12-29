import { Mail } from "lucide-react";
import type { Contact } from "@/lib/contact";

function LinkedInIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-[18px] fill-current">
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.13 1.45-2.13 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" />
    </svg>
  );
}

const link = "grid size-11 place-items-center rounded-full text-soft transition duration-200 hover:bg-ink hover:text-paper active:translate-y-px";

export function ContactIcons({ contact: { email, linkedin }, className = "" }: { contact: Contact; className?: string }) {
  if (!email && !linkedin) return null;
  return (
    <ul className={`flex gap-1 ${className}`}>
      {email && (
        <li>
          <a href={`mailto:${email}`} aria-label="Email" title="Email" className={link}>
            <Mail aria-hidden className="size-5" />
          </a>
        </li>
      )}
      {linkedin && (
        <li>
          <a href={linkedin} aria-label="LinkedIn" title="LinkedIn" className={link}>
            <LinkedInIcon />
          </a>
        </li>
      )}
    </ul>
  );
}

export function ContactLinks({ contact }: { contact: Contact }) {
  if (!contact.email && !contact.linkedin) return null;
  return (
    <div className="flex items-center gap-3">
      <p>Get in touch</p>
      <ContactIcons contact={contact} />
    </div>
  );
}
