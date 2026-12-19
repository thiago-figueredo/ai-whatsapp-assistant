import pino, { type DestinationStream } from "pino";

export function createLogger(destination?: DestinationStream, level = "info") {
  return pino(
    {
      level,
      base: undefined,
      messageKey: "message",
      timestamp: pino.stdTimeFunctions.isoTime,
      formatters: { level: (label) => ({ level: label }) },
    },
    destination,
  );
}

export const logger = createLogger(undefined, process.env.LOG_LEVEL);

export type Logger = ReturnType<typeof createLogger>;
