import { describe, expect, it } from "vitest";
import packageJson from "../package.json";
import { runtimePackages } from "./runtime-dependencies.utils";

describe("production install", () => {
  it("has every package that the app imports", () => {
    const installed = Object.keys(packageJson.dependencies);

    expect(runtimePackages().filter((name) => !installed.includes(name))).toEqual([]);
  });
});
