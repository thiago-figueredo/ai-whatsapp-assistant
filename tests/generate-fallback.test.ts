import { AI_ASSISTANT_OUTPUT_SCHEMA } from "../schemas/ai-assistant-output.schema";
import { afterEach, describe, expect, it, vi } from "vitest";
import { withFallback } from "../services/llm";
import { logger } from "../lib/logger";

const args = {
  system: "s",
  schema: AI_ASSISTANT_OUTPUT_SCHEMA,
  messages: [{ role: "user" as const, content: "p" }],
};

afterEach(() => vi.restoreAllMocks());

describe("withFallback", () => {
  it("does not call the fallback when the default model works", async () => {
    const primary = vi.fn().mockResolvedValue("a");
    const fallback = vi.fn();

    expect(await withFallback(primary, fallback)(args)).toBe("a");
    expect(fallback).not.toHaveBeenCalled();
  });

  it("calls the fallback once when the default model fails", async () => {
    vi.spyOn(logger, "error").mockImplementation(() => {});
    const primary = vi.fn().mockRejectedValue(new Error("overloaded"));
    const fallback = vi.fn().mockResolvedValue("b");

    expect(await withFallback(primary, fallback)(args)).toBe("b");
    expect(primary).toHaveBeenCalledTimes(1);
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(fallback).toHaveBeenCalledWith(args);
  });

  it("throws the fallback error when both fail, so the retry rules apply", async () => {
    vi.spyOn(logger, "error").mockImplementation(() => {});
    const primary = vi.fn().mockRejectedValue(new Error("first"));
    const fallback = vi.fn().mockRejectedValue(new Error("second"));

    await expect(withFallback(primary, fallback)(args)).rejects.toThrow(
      "second",
    );
    expect(fallback).toHaveBeenCalledTimes(1);
  });
});
