import { Elysia } from "elysia";
import { vi } from "vitest";
import { createLogger } from "../lib/logger";
import { tagConversation } from "../lib/telemetry";
import { requestLogger, traceRequest } from "../utils/request-logger.utils";

export function createLoggedApp() {
  const lines: Record<string, unknown>[] = [];
  const logger = createLogger({ write: (line: string) => void lines.push(JSON.parse(line)) });
  const app = new Elysia()
    .use(requestLogger(logger))
    .post("/ok", () => ({ ok: true }))
    .post("/tagged", ({ request }) =>
      traceRequest(request, async () => {
        tagConversation("conversation-1");
        return { ok: true };
      }),
    )
    .post("/echo", () => ({ ok: true }), { parse: "text" })
    .post("/denied", ({ status }) => status(401, { error: "no" }))
    .post("/broken", () => {
      const cause = new Error("relation does not exist");
      throw Object.assign(new Error("query with secret-param", { cause }), { params: ["secret-param"] });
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
