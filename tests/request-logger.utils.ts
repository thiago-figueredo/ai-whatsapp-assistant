import { Elysia } from "elysia";
import { vi } from "vitest";
import { createLogger } from "../lib/logger";
import { requestLogger } from "../utils/request-logger.utils";

export function createLoggedApp() {
  const lines: Record<string, unknown>[] = [];
  const logger = createLogger({ write: (line: string) => void lines.push(JSON.parse(line)) });
  const app = new Elysia()
    .use(requestLogger(logger))
    .post("/ok", () => ({ ok: true }))
    .post("/denied", ({ status }) => status(401, { error: "no" }))
    .post("/broken", () => {
      throw new Error("query with secret-param", { cause: new Error("relation does not exist") });
    });

  const send = async (path: string, init: RequestInit = { method: "POST" }) => {
    const before = lines.length;
    await app.handle(new Request(`http://localhost${path}`, init));
    await vi.waitFor(() => {
      if (lines.length === before) throw new Error("no log line yet");
    });
    return lines.slice(before);
  };

  return { send };
}
