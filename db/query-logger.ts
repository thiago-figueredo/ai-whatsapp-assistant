import { tracingChannel } from "node:diagnostics_channel";
import { type Context, context, trace } from "@opentelemetry/api";
import { logger } from "../lib/logger";
import { errorFields } from "../utils/error.utils";

// The fields that postgres.js publishes for each query. Times are in milliseconds.
type PublishedQuery = {
  query: string | null;
  command: string | null;
  count: number | null;
  queued: number;
  sent: number | null;
  complete: number | null;
  error?: unknown;
};

const round = (ms: number) => Math.round(ms * 100) / 100;

// Logs the SQL text and the time of each query. The parameter values are not logged.
export function logQueries() {
  const channel = tracingChannel("postgres:query");
  // The query settles in a socket callback, so keep the context of the caller.
  const callers = new WeakMap<object, Context>();

  const handlers = {
    start(message: unknown) {
      callers.set(message as object, context.active());
    },
    end() {},
    asyncStart() {},
    error() {},
    asyncEnd(message: unknown) {
      const { query, command, count, queued, sent, complete, error } = message as PublishedQuery;
      const caller = callers.get(message as object) ?? context.active();
      const fields = {
        query,
        dbOperation: command,
        rows: count,
        durationMs: round((complete ?? queued) - queued),
        // The part of durationMs that the query waited for a connection.
        waitMs: sent === null ? undefined : round(sent - queued),
      };

      context.with(caller, () => {
        if (error) return logger.error({ event: "db.query_failed", ...fields, ...errorFields(error) }, "DB query failed");
        // A query outside a span belongs to no request or job, for example the claim that the worker runs every second.
        if (trace.getActiveSpan()) return logger.info({ event: "db.query", ...fields }, "DB query");
        logger.debug({ event: "db.query", ...fields }, "DB query");
      });
    },
  };

  channel.subscribe(handlers);
  return () => void channel.unsubscribe(handlers);
}
