import { describe, expect, it } from "vitest";
import { z } from "zod";
import { parseEnv } from "../utils/env.utils";

const schema = z.object({ TOKEN: z.string().min(1), KEY: z.string().min(32) });

describe("parseEnv", () => {
  it("return the values when all variables are valid", () => {
    const source = { TOKEN: "token", KEY: "k".repeat(32) };
    expect(parseEnv(schema, source)).toEqual(source);
  });

  it("name each missing variable", () => {
    expect(() => parseEnv(schema, {})).toThrow("- TOKEN: missing\n- KEY: missing");
  });

  it("name an invalid variable without its value", () => {
    const parse = () => parseEnv(schema, { TOKEN: "token", KEY: "secret-value" });
    expect(parse).toThrow("- KEY: Too small");
    expect(parse).not.toThrow("secret-value");
  });
});
