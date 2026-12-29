import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AI_ASSISTANT_SCHEMA,
  INTAKE_FIELDS_SCHEMA,
} from "../schemas/business-config.schema";
import { parseConfig } from "../utils/config.utils";
import { logger } from "../lib/logger";

afterEach(() => vi.restoreAllMocks());

describe("parseConfig", () => {
  it("return the value for a valid AI assistant config", () => {
    const aiAssistant = { language: "en", guardrails: ["Never promise a price."] };
    expect(parseConfig(AI_ASSISTANT_SCHEMA, aiAssistant, "business 1")).toEqual({ ok: true, value: aiAssistant });
  });

  it("log and return ok false for an invalid AI assistant config", () => {
    const error = vi.spyOn(logger, "error").mockImplementation(() => {});
    expect(parseConfig(AI_ASSISTANT_SCHEMA, { language: "" }, "business 1").ok).toBe(false);
    expect(error).toHaveBeenCalledWith(expect.anything(), expect.stringContaining("business 1"));
  });

  it("reject intake fields with a repeated key", () => {
    vi.spyOn(logger, "error").mockImplementation(() => {});
    const field = { key: "kwh", label: "Use", type: "text", example: "350 kWh" };
    expect(parseConfig(INTAKE_FIELDS_SCHEMA, [field, field], "workflow 1").ok).toBe(false);
  });

  it("reject an AI assistant config without a language", () => {
    vi.spyOn(logger, "error").mockImplementation(() => {});
    expect(parseConfig(AI_ASSISTANT_SCHEMA, { guardrails: [] }, "business 1").ok).toBe(false);
  });
});
