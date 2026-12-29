import { context } from "@opentelemetry/api";
import { logs, SeverityNumber } from "@opentelemetry/api-logs";
import pino, { type DestinationStream } from "pino";
import { conversationOf, logFields } from "./telemetry";

const SEVERITIES: Record<string, SeverityNumber> = {
  trace: SeverityNumber.TRACE,
  debug: SeverityNumber.DEBUG,
  info: SeverityNumber.INFO,
  warn: SeverityNumber.WARN,
  error: SeverityNumber.ERROR,
  fatal: SeverityNumber.FATAL,
};

export const otelLogStream: DestinationStream = {
  write(line: string) {
    const { level, time, message, ...attributes } = JSON.parse(line);
    logs.getLogger("pino").emit({
      severityNumber: SEVERITIES[level],
      severityText: level,
      timestamp: new Date(time),
      body: message,
      attributes,
    });
  },
};

export function createLogger(destination?: DestinationStream, level = "info") {
  return pino(
    {
      level,
      base: undefined,
      messageKey: "message",
      mixin: () => {
        const conversationId = conversationOf(context.active());
        return { ...logFields(), ...(conversationId && { conversationId }) };
      },
      timestamp: pino.stdTimeFunctions.isoTime,
      formatters: { level: (label) => ({ level: label }) },
    },
    destination,
  );
}

const stdoutAndTelemetry = pino.multistream([
  { level: "trace", stream: pino.destination(1) },
  { level: "trace", stream: otelLogStream },
]);

export const logger = createLogger(stdoutAndTelemetry, process.env.LOG_LEVEL);

export type Logger = ReturnType<typeof createLogger>;
