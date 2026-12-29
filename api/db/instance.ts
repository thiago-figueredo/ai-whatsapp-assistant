import { env } from "../lib/env";
import { createDb } from "./client";
import { logQueries } from "./query-logger";

logQueries();

export const { db } = createDb(env.DATABASE_URL);
