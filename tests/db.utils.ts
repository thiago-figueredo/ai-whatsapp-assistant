import { randomBytes } from "node:crypto";
import postgres from "postgres";
import { createDb } from "../db/client";
import { runMigrations } from "../db/migrate";

const ADMIN_URL = process.env.TEST_DATABASE_URL ?? "postgres://app:app@localhost:5432/app";

/** Create an empty database for one test file, run the migrations, and return a cleanup function. */
export async function createTestDb() {
  const name = `test_${randomBytes(6).toString("hex")}`;
  const admin = postgres(ADMIN_URL, { max: 1 });
  await admin.unsafe(`CREATE DATABASE ${name}`);

  const url = new URL(ADMIN_URL);
  url.pathname = `/${name}`;
  await runMigrations(url.toString());

  const { db, client } = createDb(url.toString());
  return {
    db,
    client,
    async close() {
      await client.end();
      await admin.unsafe(`DROP DATABASE ${name} WITH (FORCE)`);
      await admin.end();
    },
  };
}

/** The error code that Postgres gives for a broken unique rule. */
export async function uniqueViolation(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    let current: unknown = error;
    while (current && typeof current === "object") {
      if ("code" in current) return (current as { code: string }).code;
      current = (current as { cause?: unknown }).cause;
    }
    throw error;
  }
  throw new Error("Expected the query to fail");
}
