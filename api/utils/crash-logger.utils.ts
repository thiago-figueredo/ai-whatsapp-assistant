import type { Logger } from "../lib/logger";
import { errorFields } from "./error.utils";

type Flush = () => Promise<unknown>;

export function crashHandler(logger: Logger, crash: string, flush: Flush, exit: () => void = () => process.exit(1)) {
  return async (error: unknown) => {
    logger.fatal({ event: "app.crashed", reason: crash, ...errorFields(error) }, crash);
    // The logs leave in batches, so the process waits for the last one.
    await flush().finally(exit);
  };
}

export function logCrashes(logger: Logger, flush: Flush) {
  for (const event of ["uncaughtException", "unhandledRejection"] as const) {
    process.on(event, crashHandler(logger, event, flush));
  }
}
