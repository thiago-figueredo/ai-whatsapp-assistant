import { execFileSync, spawnSync } from "node:child_process";
import type { Sql } from "postgres";

export const KEY = "test-key-0123456789-abcdefghijklmnop";
export const WRONG_KEY = "wrong-key-9876543210-zyxwvutsrqponmlk";

export function postgresContainer() {
  const id = execFileSync("docker", ["ps", "-q", "--filter", "publish=5432"], {
    encoding: "utf8",
  }).trim();
  return id.split("\n")[0] || undefined;
}

export function postgresLogsSince(container: string, since: Date) {
  const { stdout, stderr } = spawnSync("docker", ["logs", "--since", since.toISOString(), container], {
    encoding: "utf8",
  });
  // Postgres writes its log to stderr.
  return stdout + stderr;
}

export function randomMarker() {
  return `marker_${Math.random().toString(36).slice(2)}`;
}

export async function waitForLogFlush() {
  await new Promise((resolve) => setTimeout(resolve, 300));
}

export async function failingStatementLog(client: Sql, container: string, silence: boolean) {
  const secret = randomMarker();
  const since = new Date(Date.now() - 1000);
  await client
    .begin(async (tx) => {
      if (silence) await tx.unsafe("SET LOCAL log_min_error_statement = 'panic'");
      await tx.unsafe(`SELECT pgp_sym_decrypt(pgp_sym_encrypt('x', 'k'), '${secret}')`);
    })
    .catch(() => {});
  await waitForLogFlush();
  return { secret, log: postgresLogsSince(container, since) };
}
