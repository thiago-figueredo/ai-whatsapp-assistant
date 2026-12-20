import { describe, expect, it } from "vitest";
import { INTAKE_FIELD_SCHEMA } from "../schemas/business-config.schema";

const field = { key: "plan", label: "Plan", example: "Basic" };

describe("INTAKE_FIELD_SCHEMA", () => {
  it.each(["text", "number", "date", "email"])("accepts the type %s", (type) => {
    expect(INTAKE_FIELD_SCHEMA.safeParse({ ...field, type }).success).toBe(true);
  });

  it("accepts a choice with its options", () => {
    const choice = { ...field, type: "choice", options: ["Basic", "Pro"] };

    expect(INTAKE_FIELD_SCHEMA.parse(choice)).toEqual(choice);
  });

  it.each([
    ["an unknown type", { ...field, type: "phone" }],
    ["a choice without options", { ...field, type: "choice" }],
    ["a choice with an empty list", { ...field, type: "choice", options: [] }],
    ["a choice with a repeated option", { ...field, type: "choice", options: ["Pro", "Pro"] }],
  ])("rejects %s", (_, value) => {
    expect(INTAKE_FIELD_SCHEMA.safeParse(value).success).toBe(false);
  });
});
