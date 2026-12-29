import { logStep } from "./log";

export type Contact = { email?: string; linkedin?: string };

/** Only for the server. The addresses are not in the repo. */
export function readContact(env: Record<string, string | undefined> = process.env): Contact {
  const read = (variable: string, isValid: (value: string) => boolean, reason: string) => {
    const value = env[variable]?.trim();
    if (value && isValid(value)) return value;
    logStep("contact link hidden", { variable, reason: value ? reason : "empty" });
  };
  return {
    email: read("CONTACT_EMAIL", (value) => value.includes("@"), "not_an_email"),
    linkedin: read("CONTACT_LINKEDIN_URL", (value) => value.startsWith("https://"), "not_an_https_address"),
  };
}
