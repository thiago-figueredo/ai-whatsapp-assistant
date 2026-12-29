import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { logQueries } from "../db/query-logger";
import { logger } from "../lib/logger";
import { inSpan } from "../lib/telemetry";
import { startTelemetry } from "../lib/telemetry-sdk";
import { createTestDb } from "./db.utils";
import { InMemorySpanExporter } from "@opentelemetry/sdk-trace";

let testDb: Awaited<ReturnType<typeof createTestDb>>;
let telemetry: ReturnType<typeof startTelemetry>;
let stop: () => void;

beforeAll(async () => {
  telemetry = startTelemetry({ serviceName: "test", spanExporter: new InMemorySpanExporter(), batch: false });
  testDb = await createTestDb();
  stop = logQueries();
});
afterAll(async () => {
  stop();
  await testDb.close();
  await telemetry.shutdown();
});
beforeEach(() => vi.restoreAllMocks());

const spy = (level: "info" | "debug" | "error") => vi.spyOn(logger, level).mockImplementation(() => {});

describe("query logs", () => {
  it("logs the SQL, the rows and the time of a query in a span, without the values", async () => {
    const info = spy("info");

    await inSpan("job", () => testDb.db.execute(sql`select ${"secret"}::text`));

    expect(info).toHaveBeenCalledWith(
      expect.objectContaining({
        query: "select $1::text",
        dbOperation: "SELECT",
        rows: 1,
        durationMs: expect.any(Number),
      }),
      "DB query",
    );
    expect(JSON.stringify(info.mock.calls)).not.toContain("secret");
  });

  it("logs the queries of a transaction", async () => {
    const info = spy("info");

    await inSpan("job", () => testDb.db.transaction((tx) => tx.execute(sql`select 2`)));

    expect(info.mock.calls.map((call) => (call[0] as unknown as { query: string }).query)).toContain("select 2");
  });

  it("logs a query outside a span only at debug level", async () => {
    const info = spy("info");
    const debug = spy("debug");

    await testDb.db.execute(sql`select 3`);

    expect(info).not.toHaveBeenCalled();
    expect(debug).toHaveBeenCalledWith(expect.objectContaining({ query: "select 3" }), "DB query");
  });

  it("logs a failed query as an error", async () => {
    const error = spy("error");

    await expect(testDb.db.execute(sql`select * from missing_table`)).rejects.toThrow();

    expect(error).toHaveBeenCalledWith(
      expect.objectContaining({ query: "select * from missing_table", durationMs: expect.any(Number) }),
      "DB query failed",
    );
  });
});
