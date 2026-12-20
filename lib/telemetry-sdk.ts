import { readFileSync } from "node:fs";
import { OpenTelemetry } from "@ai-sdk/otel";
import { type Context, context, trace } from "@opentelemetry/api";
import { logs } from "@opentelemetry/api-logs";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import {
  BatchLogRecordProcessor,
  LoggerProvider,
  type LogRecordExporter,
  type LogRecordProcessor,
  type ReadWriteLogRecord,
  SimpleLogRecordProcessor,
} from "@opentelemetry/sdk-logs";
import {
  BatchSpanProcessor,
  SimpleSpanProcessor,
  type Span,
  type SpanExporter,
  type SpanProcessor,
  TracerProvider,
} from "@opentelemetry/sdk-trace";
import { registerTelemetry } from "ai";
import { conversationOf, inheritedConversation } from "./telemetry";

const EXPORT_TIMEOUT_MS = 2000;
const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const environment = () => process.env.RAILWAY_ENVIRONMENT_NAME ?? process.env.NODE_ENV ?? "local";

type Options = {
  serviceName: string;
  endpoint?: string;
  spanExporter?: SpanExporter;
  logExporter?: LogRecordExporter;
  batch?: boolean;
};

const stampSpans: SpanProcessor = {
  onStart(span: Span, parent: Context) {
    const id = inheritedConversation(parent);
    if (id) span.setAttribute("conversationId", id);
  },
  onEnd() {},
  forceFlush: async () => {},
  shutdown: async () => {},
};

const stampLogs: LogRecordProcessor = {
  onEmit(record: ReadWriteLogRecord, emitted: Context = context.active()) {
    const id = conversationOf(emitted);
    if (id && record.attributes.conversationId === undefined) record.setAttribute("conversationId", id);
  },
  forceFlush: async () => {},
  shutdown: async () => {},
};

export function startTelemetry({
  serviceName,
  endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
  spanExporter,
  logExporter,
  batch = true,
}: Options) {
  // The stdout logs need the conversationId even when nothing is exported.
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  if (!endpoint && !spanExporter) return { shutdown: async () => {} };

  const spans = spanExporter ?? new OTLPTraceExporter({ timeoutMillis: EXPORT_TIMEOUT_MS });
  const records = logExporter ?? new OTLPLogExporter({ timeoutMillis: EXPORT_TIMEOUT_MS });
  const resource = resourceFromAttributes({
    "service.name": serviceName,
    "service.version": version,
    "deployment.environment": environment(),
  });

  const tracerProvider = new TracerProvider({
    resource,
    spanProcessors: [
      stampSpans,
      batch ? new BatchSpanProcessor({ exporter: spans }) : new SimpleSpanProcessor({ exporter: spans }),
    ],
  });
  const loggerProvider = new LoggerProvider({
    resource,
    processors: [
      stampLogs,
      batch
        ? new BatchLogRecordProcessor({ exporter: records })
        : new SimpleLogRecordProcessor({ exporter: records }),
    ],
  });

  trace.setGlobalTracerProvider(tracerProvider);
  logs.setGlobalLoggerProvider(loggerProvider);
  registerTelemetry(new OpenTelemetry());

  return {
    shutdown: async () => {
      await Promise.allSettled([tracerProvider.shutdown(), loggerProvider.shutdown()]);
    },
  };
}
