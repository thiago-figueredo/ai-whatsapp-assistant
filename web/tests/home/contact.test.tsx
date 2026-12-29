import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ContactLinks } from "@/components/home/contact-links";
import { readContact } from "@/lib/contact";

const env = { CONTACT_EMAIL: "person@example.com", CONTACT_LINKEDIN_URL: "https://www.linkedin.com/in/person/" };

describe("contact links", () => {
  it("opens the email and the LinkedIn profile from the environment", () => {
    render(<ContactLinks contact={readContact(env)} />);
    expect(screen.getByRole("link", { name: "Email" })).toHaveAttribute("href", "mailto:person@example.com");
    expect(screen.getByRole("link", { name: "LinkedIn" })).toHaveAttribute("href", env.CONTACT_LINKEDIN_URL);
  });

  it("hides an icon without a value, and the title when no value exists", () => {
    const { rerender } = render(<ContactLinks contact={readContact({ ...env, CONTACT_EMAIL: "" })} />);
    expect(screen.queryByRole("link", { name: "Email" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "LinkedIn" })).toBeVisible();
    rerender(<ContactLinks contact={readContact({})} />);
    expect(screen.queryByText("Get in touch")).not.toBeInTheDocument();
  });

  it("logs why an icon is hidden, without the wrong value", () => {
    expect(readContact({ ...env, CONTACT_LINKEDIN_URL: "javascript:alert(1)" }).linkedin).toBeUndefined();
    expect(console.info).toHaveBeenCalledWith("[chat] contact link hidden", { variable: "CONTACT_LINKEDIN_URL", reason: "not_an_https_address" });
  });
});
