import type { Logger } from "../lib/logger";
import { errorFields } from "./error.utils";

export function logCrashes(logger: Logger) {
  for (const event of ["uncaughtException", "unhandledRejection"] as const) {
    process.on(event, (error) => {
      logger.fatal(errorFields(error), event);
      process.exit(1);
    });
  }
}
