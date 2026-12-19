import pino, { type DestinationStream } from "pino";

export function createLogger(destination?: DestinationStream) {
  return pino(
    {
      base: undefined,
      messageKey: "message",
      timestamp: pino.stdTimeFunctions.isoTime,
      formatters: { level: (label) => ({ level: label }) },
    },
    destination,
  );
}

export const logger = createLogger();

export type Logger = ReturnType<typeof createLogger>;
