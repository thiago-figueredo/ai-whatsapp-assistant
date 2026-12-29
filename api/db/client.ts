import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export function createDb(url: string) {
  const client = postgres(url);
  const db = drizzle({ client, schema });
  return { db, client };
}

export type Db = ReturnType<typeof createDb>["db"];

export type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type Executor = Db | Transaction;
