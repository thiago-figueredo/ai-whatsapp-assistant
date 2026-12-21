import { describe, expect, it } from "vitest";
import { buildSystemPrompt, type PromptInput } from "../prompts/generic-ai-assistant.prompt";

const input: PromptInput = {
  business: {
    name: "Sol Clinic",
    summary: "A dental clinic in Imperatriz. Open Monday to Friday.",
    services: ["Cleaning", "Braces"],
    aiAssistant: { language: "pt-BR", guardrails: ["Never promise a price.", "Never give medical advice."] },
    welcomeMessage: null,
  },
  workflows: [
    {
      slug: "booking",
      whenToUse: "The customer wants to book a visit.",
      intakeFields: [
        { key: "name", label: "Full name", type: "text", example: "Ana Souza" },
        { key: "date", label: "Preferred day", type: "text", example: "Tuesday" },
      ],
      completionMessage: "Thanks! We will confirm your visit.",
      title: null,
    },
  ],
  state: { workflowSlug: null, collectedData: {}, isFirstMessage: true },
};

const REMOVED = [/foto/i, /photo/i, /picture/i, /Já avisei/i, /already (told|notified|warned) (our|the) team/i, /kWh/i, /Lampião/i];

describe("buildSystemPrompt", () => {
  it("contain the business data", () => {
    const prompt = buildSystemPrompt(input);
    for (const text of ["Sol Clinic", "A dental clinic in Imperatriz", "Cleaning", "Braces", "pt-BR", "Never promise a price.", "Never give medical advice."]) {
      expect(prompt).toContain(text);
    }
  });

  it("describe each workflow with its fields", () => {
    const prompt = buildSystemPrompt(input);
    expect(prompt).toContain("booking");
    expect(prompt).toContain("The customer wants to book a visit.");
    expect(prompt).toContain("name: Full name");
    expect(prompt).toContain("Ana Souza");
  });

  it("show the title and the options of a choice field", () => {
    const [workflow] = input.workflows;
    const choice = { key: "plan", label: "Plan", type: "choice" as const, options: ["Basic", "Pro"], example: "Pro" };

    const prompt = buildSystemPrompt({ ...input, workflows: [{ ...workflow!, title: "Book", intakeFields: [choice] }] });

    expect(prompt).toContain("Title shown to the customer: Book");
    expect(prompt).toContain("plan: Plan (choice: Basic | Pro, example: Pro)");
  });

  it.each(REMOVED)("not contain the removed text %s", (pattern) => {
    expect(buildSystemPrompt(input)).not.toMatch(pattern);
  });

  it("not force a human on a price question", () => {
    expect(buildSystemPrompt(input)).toContain("A price question alone does not need a human.");
  });

  it("tell the model to answer from summary and services when no workflow fits", () => {
    expect(buildSystemPrompt(input)).toMatch(/no workflow fits/i);
  });

  it("tell the model to switch workflow and keep the data with the same key", () => {
    expect(buildSystemPrompt(input)).toMatch(/same key/i);
  });

  it("show the current state", () => {
    const prompt = buildSystemPrompt({
      ...input,
      state: { workflowSlug: "booking", collectedData: { name: "Ana" }, isFirstMessage: false },
    });
    expect(prompt).toContain('Current workflow: "booking"');
    expect(prompt).toContain("name: Ana");
    expect(prompt).toContain("This is not the first message");
  });

  it("forbid data that is not a workflow field and end the collection when all fields are filled", () => {
    const prompt = buildSystemPrompt(input);
    expect(prompt).toContain("Never ask for any other data or document");
    expect(prompt).toContain("When every field has a value");
    expect(prompt).toContain("ask nothing");
  });

  it("ask for each missing field in bold on its own line", () => {
    const prompt = buildSystemPrompt(input);
    expect(prompt).toContain("one line for each missing field");
    expect(prompt).toContain("*Field one:*\\n*Field two:*");
  });

  it("put each section between an opening and a closing tag", () => {
    const prompt = buildSystemPrompt(input);
    const opened = [...prompt.matchAll(/^<([a-z_]+)>$/gm)].map((match) => match[1]);
    const closed = [...prompt.matchAll(/^<\/([a-z_]+)>$/gm)].map((match) => match[1]);
    expect(opened).toEqual([
      "business",
      "language",
      "workflows",
      "how_to_choose_a_workflow",
      "several_messages",
      "intents",
      "collecting_data",
      "needs_human",
      "message_format",
      "business_rules",
      "security",
      "current_state",
      "output_format",
    ]);
    expect(closed).toEqual(opened);
    expect(prompt).not.toContain("=====");
  });

  it("introduce the AI assistant only on the first message", () => {
    expect(buildSystemPrompt(input)).toContain("This is the first message");
  });

  it("ask for the introduction also when the first message completes the collection", () => {
    expect(buildSystemPrompt(input)).toContain("also when the reply only thanks the customer");
  });

  it("keep the introduction and the thank you together", () => {
    expect(buildSystemPrompt(input)).toContain("The introduction never replaces the rest of the reply");
  });

  it("ask for the unit of a number that has none", () => {
    expect(buildSystemPrompt(input)).toContain("a number without a unit is not a value yet");
  });

  it("forbid any statement about a topic that a business rule forbids", () => {
    expect(buildSystemPrompt(input)).toContain("not even a general statement");
  });

  it("work for a business without workflows", () => {
    const prompt = buildSystemPrompt({ ...input, workflows: [] });
    expect(prompt).toContain("This business has no workflows");
  });

  it("tells the model to ask for no data in a workflow without fields", () => {
    const workflows = [{ ...input.workflows[0]!, intakeFields: [] }];

    expect(buildSystemPrompt({ ...input, workflows })).toContain("Fields to collect: none.");
  });

  it("match the snapshot", () => {
    expect(buildSystemPrompt(input)).toMatchSnapshot();
  });
});
