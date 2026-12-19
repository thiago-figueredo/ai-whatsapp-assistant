import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { logger } from "../lib/logger";

export async function runMigrations(url: string) {
  // One connection: the runner must not leave an open pool behind.
  const client = postgres(url, { max: 1 });
  try {
    await migrate(drizzle({ client }), {
      migrationsFolder: new URL("./migrations", import.meta.url).pathname,
    });
  } finally {
    await client.end();
  }
}

if (import.meta.main) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  await runMigrations(url);
  logger.info("Migrations applied");
}
