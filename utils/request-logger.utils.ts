import { type Context, context } from "@opentelemetry/api";
import { Elysia } from "elysia";
import type { Logger } from "../lib/logger";
import { inSpan, withLogFields } from "../lib/telemetry";
import { errorFields } from "./error.utils";

const traced = new WeakMap<Request, Context>();
const requestIds = new WeakMap<Request, string>();

export function traceRequest<T>(request: Request, handle: () => Promise<T>) {
  return inSpan(`${request.method} ${new URL(request.url).pathname}`, () => {
    const requestId = crypto.randomUUID();
    requestIds.set(request, requestId);
    return withLogFields({ requestId }, () => {
      traced.set(request, context.active());
      return handle();
    });
  });
}

export function requestLogger(logger: Logger) {
  const started = new WeakMap<Request, number>();
  const failures = new WeakMap<Request, ReturnType<typeof errorFields>>();

  return new Elysia({ name: "request-logger" })
    .onRequest(({ request }) => {
      started.set(request, performance.now());
    })
    .onError({ as: "global" }, ({ request, error }) => {
      failures.set(request, errorFields(error));
    })
    .onAfterResponse({ as: "global" }, ({ request, set, responseValue }) => {
      const status = responseStatus(responseValue, set.status);
      const { method } = request;
      const path = new URL(request.url).pathname;
      const durationMs = Math.round(performance.now() - (started.get(request) ?? performance.now()));
      const level = status >= 500 ? "error" : status >= 400 ? "warn" : "info";

      const requestContext = traced.get(request) ?? context.active();

      context.with(requestContext, () =>
        logger[level](
          {
            event: "http.request",
            requestId: requestIds.get(request) ?? crypto.randomUUID(),
            method,
            path,
            httpStatus: status,
            durationMs,
            ...(status >= 400 && { responseBody: JSON.stringify(responseBody(responseValue)) }),
            ...failures.get(request),
          },
          `${method} ${path} ${status}`,
        ),
      );
    });
}

function responseStatus(response: unknown, fallback: number | string | undefined): number {
  if (response instanceof Response) return response.status;
  const code = (response as { code?: unknown } | undefined)?.code;
  if (typeof code === "number") return code;
  return typeof fallback === "number" ? fallback : 200;
}

function responseBody(response: unknown): unknown {
  if (response instanceof Response || response instanceof Error) return undefined;
  return (response as { response?: unknown } | undefined)?.response ?? response;
}
