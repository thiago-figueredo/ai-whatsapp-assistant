import { describe, expect, it } from "vitest";
import {
  allIntakeFieldsFilled,
  carryOverCollectedData,
  collectedDataToRecord,
  deduplicateIntakeFields,
} from "../utils/intake.utils";
import { field } from "./intake.utils";

describe("deduplicateIntakeFields", () => {
  it("keep the first field of each key and the original order", () => {
    const fields = [field("name"), field("city"), field("name", "Other name"), field("age")];
    expect(deduplicateIntakeFields(fields)).toEqual([field("name"), field("city"), field("age")]);
  });

  it("return the same fields when no key repeats", () => {
    const fields = [field("name"), field("city")];
    expect(deduplicateIntakeFields(fields)).toEqual(fields);
  });
});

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
