import { describe, expect, it } from "vitest";
import {
  allIntakeFieldsFilled,
  carryOverCollectedData,
  collectedDataToRecord,
} from "../utils/intake.utils";

const field = (key: string) => ({ key, label: key, type: "text", example: "" });

describe("allIntakeFieldsFilled", () => {
  it("return true when every field has a value", () => {
    expect(allIntakeFieldsFilled([field("name"), field("city")], { name: "Ana", city: "Imperatriz" })).toBe(true);
  });

  it("return false when one field is missing", () => {
    expect(allIntakeFieldsFilled([field("name"), field("city")], { name: "Ana" })).toBe(false);
  });

  it("treat a blank value as missing", () => {
    expect(allIntakeFieldsFilled([field("name")], { name: "   " })).toBe(false);
  });

  it("return false for a workflow without fields", () => {
    expect(allIntakeFieldsFilled([], { name: "Ana" })).toBe(false);
  });

  it("ignore extra keys", () => {
    expect(allIntakeFieldsFilled([field("name")], { name: "Ana", other: "x" })).toBe(true);
  });
});

describe("collectedDataToRecord", () => {
  it("convert entries and drop blank values", () => {
    expect(
      collectedDataToRecord([
        { key: "name", value: " Ana " },
        { key: "city", value: "" },
      ]),
    ).toEqual({ name: "Ana" });
  });
});

describe("carryOverCollectedData", () => {
  it("keep only the keys of the new workflow", () => {
    expect(carryOverCollectedData({ name: "Ana", kwh: "350" }, [field("name"), field("date")])).toEqual({ name: "Ana" });
  });

  it("return an empty object when no key matches", () => {
    expect(carryOverCollectedData({ kwh: "350" }, [field("date")])).toEqual({});
  });
});
