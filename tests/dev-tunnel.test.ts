import { describe, expect, it } from "vitest";
import { isLocal, parseTunnelUrl, retryBusyTunnel } from "../utils/dev-tunnel.utils";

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

describe("retryBusyTunnel", () => {
  const busy = new Error("ngrok stopped: ERR_NGROK_334");
  const options = { attempts: 3, delayMs: 0 };

  it("tries again while ngrok still holds the address", async () => {
    let calls = 0;
    const start = async () => {
      if (++calls < 3) throw busy;
      return "https://app.ngrok.dev";
    };

    await expect(retryBusyTunnel(start, options)).resolves.toBe("https://app.ngrok.dev");
  });

  it("gives up after the last attempt", async () => {
    let calls = 0;
    const start = async () => {
      calls++;
      throw busy;
    };

    await expect(retryBusyTunnel(start, options)).rejects.toBe(busy);
    expect(calls).toBe(3);
  });

  it("tries again while ngrok still counts the old sessions", async () => {
    let calls = 0;
    const start = async () => {
      if (++calls < 2) throw new Error("ERR_NGROK_108");
      return "https://app.ngrok.dev";
    };

    await expect(retryBusyTunnel(start, options)).resolves.toBe("https://app.ngrok.dev");
  });

  it("does not try again after another error", async () => {
    let calls = 0;
    const start = async () => {
      calls++;
      throw new Error("ERR_NGROK_105");
    };

    await expect(retryBusyTunnel(start, options)).rejects.toThrow("ERR_NGROK_105");
    expect(calls).toBe(1);
  });
});
