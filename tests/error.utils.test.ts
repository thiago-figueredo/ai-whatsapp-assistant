import { describe, expect, it } from "vitest";
import { errorFields } from "../utils/error.utils";

describe("errorFields", () => {
  it("give the name, the message and the stack frames", () => {
    const fields = errorFields(new TypeError("boom"));

    expect(fields).toMatchObject({ errorName: "TypeError", errorMessage: "boom" });
    expect(fields.errorStack).toContain("at ");
  });

  it("give the database message of a failed query without its values", () => {
    const error = Object.assign(new Error("Failed query: select\nparams: secret-param", { cause: new Error("no table") }), {
      params: ["secret-param"],
    });

    expect(errorFields(error).errorMessage).toBe("no table");
    expect(JSON.stringify(errorFields(error))).not.toContain("secret-param");
  });

  it("accept a value that is not an error", () => {
    expect(errorFields("text")).toEqual({ errorMessage: "text" });
  });
});
