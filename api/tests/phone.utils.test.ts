import { describe, expect, it } from "vitest";
import { ALLOWED_PHONES_SCHEMA } from "../utils/phone.utils";

describe("ALLOWED_PHONES_SCHEMA", () => {
  it.each([undefined, "", " , "])("gives an empty list for %j", (value) => {
    expect(ALLOWED_PHONES_SCHEMA.parse(value)).toEqual([]);
  });

  it("keeps only the digits of each phone", () => {
    expect(ALLOWED_PHONES_SCHEMA.parse("+55 (11) 99999-0000, 5511888880000")).toEqual([
      "5511999990000",
      "5511888880000",
    ]);
  });

  // A dropped entry could leave the list empty, and an empty list answers everyone.
  it.each(["abc", "5511999990000;5511888880000", "+"])("rejects %j", (value) => {
    expect(ALLOWED_PHONES_SCHEMA.safeParse(value).success).toBe(false);
  });
});
