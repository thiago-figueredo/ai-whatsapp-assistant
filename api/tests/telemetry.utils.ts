import { InMemoryLogRecordExporter } from "@opentelemetry/sdk-logs";
import { InMemorySpanExporter } from "@opentelemetry/sdk-trace";
import { startTelemetry } from "../lib/telemetry-sdk";

export function captureTelemetry() {
  const spanExporter = new InMemorySpanExporter();
  const logExporter = new InMemoryLogRecordExporter();
  const telemetry = startTelemetry({ serviceName: "test", spanExporter, logExporter, batch: false });

  return {
    spans: () => spanExporter.getFinishedSpans(),
    span: (name: string) => spanExporter.getFinishedSpans().find((span) => span.name === name)!,
    records: () => logExporter.getFinishedLogRecords(),
    reset() {
      spanExporter.reset();
      logExporter.reset();
    },
    shutdown: telemetry.shutdown,
  };
}

export class FakeRepository {
  private readonly rows = ["row"];

  async find(_value: string) {
    return this.rows;
  }

  async fail(value: string): Promise<never> {
    const cause = new Error("relation does not exist");
    throw Object.assign(new Error(`query with ${value}`, { cause }), { params: [value] });
  }
}
