import { Elysia } from "elysia";
import type { Logger } from "../lib/logger";

export function requestLogger(logger: Logger) {
  const started = new WeakMap<Request, number>();
  const failures = new WeakMap<Request, { errorName: string; errorCause?: string }>();

  return new Elysia({ name: "request-logger" })
    .onRequest(({ request }) => {
      started.set(request, performance.now());
    })
    .onError({ as: "global" }, ({ request, error }) => {
      // The error message of a failed query holds its values, so only the cause is logged.
      if (error instanceof Error) {
        const cause = error.cause instanceof Error ? error.cause.message : undefined;
        failures.set(request, { errorName: error.name, errorCause: cause });
      }
    })
    .onAfterResponse({ as: "global" }, ({ request, set, responseValue }) => {
      const status = responseStatus(responseValue, set.status);
      const { method } = request;
      const path = new URL(request.url).pathname;
      const durationMs = Math.round(performance.now() - (started.get(request) ?? performance.now()));
      const level = status >= 500 ? "error" : status >= 400 ? "warn" : "info";

      logger[level](
        { requestId: crypto.randomUUID(), method, path, status, durationMs, ...failures.get(request) },
        `${method} ${path} ${status}`,
      );
    });
}

function responseStatus(response: unknown, fallback: number | string | undefined): number {
  if (response instanceof Response) return response.status;
  const code = (response as { code?: unknown } | undefined)?.code;
  if (typeof code === "number") return code;
  return typeof fallback === "number" ? fallback : 200;
}
