import { describe, expect, it } from "vitest";
import { isLocal, parseTunnelUrl } from "../utils/dev-tunnel.utils";

describe("isLocal", () => {
  it("is true without NODE_ENV", () => {
    expect(isLocal({})).toBe(true);
  });

  it("is true in development", () => {
    expect(isLocal({ NODE_ENV: "development" })).toBe(true);
  });

  it("is false in production", () => {
    expect(isLocal({ NODE_ENV: "production" })).toBe(false);
  });
});

describe("parseTunnelUrl", () => {
  it("reads the public URL of the started tunnel", () => {
    const line = JSON.stringify({ msg: "started tunnel", url: "https://abc.ngrok-free.app" });

    expect(parseTunnelUrl(line)).toBe("https://abc.ngrok-free.app");
  });

  it("ignores other log records", () => {
    expect(parseTunnelUrl(JSON.stringify({ msg: "client session established" }))).toBeUndefined();
  });

  it("ignores lines that are not JSON", () => {
    expect(parseTunnelUrl("ERROR: authentication failed")).toBeUndefined();
  });
});
