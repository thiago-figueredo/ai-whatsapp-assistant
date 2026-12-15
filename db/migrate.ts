import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

export async function runMigrations(url: string) {
  // Migrations need one connection only.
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
  console.log("Migrations applied");
}
