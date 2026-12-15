import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ASSISTANT_SCHEMA,
  INTAKE_FIELDS_SCHEMA,
  PROFILE_SCHEMA,
} from "../schemas/business-config.schema";
import { parseConfig } from "../utils/config.utils";

afterEach(() => vi.restoreAllMocks());

describe("parseConfig", () => {
  it("return the value for a valid profile", () => {
    const profile = { summary: "We sell.", services: ["A"] };
    expect(parseConfig(PROFILE_SCHEMA, profile, "business 1")).toEqual({ ok: true, value: profile });
  });

  it("log and return ok false for an invalid profile", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(parseConfig(PROFILE_SCHEMA, { summary: "" }, "business 1").ok).toBe(false);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("business 1"), expect.anything());
  });

  it("reject intake fields with a repeated key", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const field = { key: "kwh", label: "Use", type: "text", example: "350 kWh" };
    expect(parseConfig(INTAKE_FIELDS_SCHEMA, [field, field], "workflow 1").ok).toBe(false);
  });

  it("reject an assistant config without a language", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(parseConfig(ASSISTANT_SCHEMA, { guardrails: [] }, "business 1").ok).toBe(false);
  });
});
