import { describe, expect, it } from "vitest";
import { promptTemplate, promptVersion } from "../prompts/prompt-template";

describe("promptTemplate", () => {
  it("hold placeholders in place of the business data", () => {
    const template = promptTemplate();
    for (const text of ["{business_name}", "{business_summary}", "{workflow_slug}", "{guardrail}"]) {
      expect(template).toContain(text);
    }
    expect(template).not.toContain("Lampião");
  });

  it("hold the text of the first and of the later messages", () => {
    const template = promptTemplate();
    expect(template).toContain("This is the first message");
    expect(template).toContain("This is not the first message");
  });
});

describe("promptVersion", () => {
  it("change only when the text changes", () => {
    expect(promptVersion("a")).toMatch(/^[0-9a-f]{12}$/);
    expect(promptVersion("a")).toBe(promptVersion("a"));
    expect(promptVersion("a")).not.toBe(promptVersion("b"));
  });
});
