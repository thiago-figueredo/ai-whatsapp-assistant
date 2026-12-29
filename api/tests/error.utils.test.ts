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

  it("give the status and the answer of a failed provider call", () => {
    const error = Object.assign(new Error("Bad Request"), { statusCode: 429, responseBody: "quota exceeded" });

    expect(errorFields(error)).toMatchObject({ errorStatus: 429, errorResponse: "quota exceeded" });
  });

  it("give the code and the message of the cause", () => {
    const cause = Object.assign(new Error("connect refused"), { code: "ECONNREFUSED" });

    expect(errorFields(new Error("fetch failed", { cause }))).toMatchObject({
      errorMessage: "fetch failed",
      errorCause: "connect refused",
      errorCode: "ECONNREFUSED",
    });
  });

  it("give the last error of a call that was retried", () => {
    const lastError = Object.assign(new Error("Unavailable"), { statusCode: 503 });

    expect(errorFields(Object.assign(new Error("Failed after 3 attempts"), { lastError }))).toMatchObject({
      errorStatus: 503,
    });
  });

  it("accept a value that is not an error", () => {
    expect(errorFields("text")).toEqual({ errorMessage: "text" });
  });
});
