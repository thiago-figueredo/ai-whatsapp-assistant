import { execFileSync, spawnSync } from "node:child_process";
import { inspect } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { insertChannel, findChannel } from "../db/channels";
import { businesses } from "../db/schema";
import { createTestDb } from "./db.utils";

const KEY = "test-key-0123456789-abcdefghijklmnop";
const WRONG_KEY = "wrong-key-9876543210-zyxwvutsrqponmlk";
const TOKEN = "sk_live_super-secret-token-1234";

let testDb: Awaited<ReturnType<typeof createTestDb>>;
let businessId: string;
let counter = 0;

beforeAll(async () => {
  testDb = await createTestDb();
  const [business] = await testDb.db
    .insert(businesses)
    .values({
      name: "Business",
      email: "channels@example.com",
      summary: "We sell things.",
      services: ["A"],
      assistant: { language: "en", guardrails: [] },
    })
    .returning();
  businessId = business!.id;
});

afterAll(async () => {
  await testDb.close();
});

function newChannel(overrides: { externalId?: string } = {}) {
  counter += 1;
  return {
    businessId,
    provider: "datafy",
    externalId: overrides.externalId ?? `PNID-${counter}`,
    phoneNumber: `55990000${counter}`,
    providerToken: TOKEN,
  };
}

function postgresContainer() {
  const id = execFileSync("docker", ["ps", "-q", "--filter", "publish=5432"], {
    encoding: "utf8",
  }).trim();
  return id.split("\n")[0] || undefined;
}

function postgresLogsSince(container: string, since: Date) {
  const { stdout, stderr } = spawnSync("docker", ["logs", "--since", since.toISOString(), container], {
    encoding: "utf8",
  });
  // Postgres writes its log to stderr.
  return stdout + stderr;
}

describe("channel helpers", () => {
  it("reads back the token that was inserted", async () => {
    const channel = newChannel();
    await insertChannel(testDb.db, KEY, channel);

    const found = await findChannel(testDb.db, KEY, {
      provider: channel.provider,
      externalId: channel.externalId,
    });

    expect(found).toMatchObject({
      businessId,
      externalId: channel.externalId,
      phoneNumber: channel.phoneNumber,
      providerToken: TOKEN,
    });
  });

  it("stores the token encrypted", async () => {
    const channel = newChannel();
    await insertChannel(testDb.db, KEY, channel);

    const [row] = await testDb.client`
      SELECT provider_token FROM channels WHERE external_id = ${channel.externalId}`;

    expect(Buffer.from(row!.provider_token).includes(TOKEN)).toBe(false);
  });

  it("returns undefined for an unknown channel", async () => {
    expect(
      await findChannel(testDb.db, KEY, { provider: "datafy", externalId: "missing" }),
    ).toBeUndefined();
  });

  it("fails with a wrong key and does not expose the token or a key", async () => {
    const channel = newChannel();
    await insertChannel(testDb.db, KEY, channel);

    const error = await findChannel(testDb.db, WRONG_KEY, {
      provider: channel.provider,
      externalId: channel.externalId,
    }).then(
      () => expect.fail("findChannel did not fail"),
      (reason) => reason as Error,
    );

    expect(error.message).toMatch(/Wrong key or corrupt data/);
    const text = `${error.message}\n${inspect(error, { depth: 10 })}`;
    for (const secret of [TOKEN, KEY, WRONG_KEY]) expect(text).not.toContain(secret);
  });

  it("does not expose the token or the key when an insert fails", async () => {
    const channel = newChannel();
    await insertChannel(testDb.db, KEY, channel);

    const error = await insertChannel(testDb.db, KEY, channel).then(
      () => expect.fail("insertChannel did not fail"),
      (reason) => reason as Error,
    );

    const text = `${error.message}\n${inspect(error, { depth: 10 })}`;
    for (const secret of [TOKEN, KEY]) expect(text).not.toContain(secret);
  });
});

describe("log_min_error_statement", () => {
  const container = postgresContainer();
  const marker = () => `marker_${Math.random().toString(36).slice(2)}`;

  async function failingStatementLog(silence: boolean) {
    const secret = marker();
    const since = new Date(Date.now() - 1000);
    await testDb.client
      .begin(async (tx) => {
        if (silence) await tx.unsafe("SET LOCAL log_min_error_statement = 'panic'");
        await tx.unsafe(`SELECT pgp_sym_decrypt(pgp_sym_encrypt('x', 'k'), '${secret}')`);
      })
      .catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 300));
    return { secret, log: postgresLogsSince(container!, since) };
  }

  it.skipIf(!container)("logs a failed statement by default", async () => {
    const { secret, log } = await failingStatementLog(false);
    expect(log).toContain(secret);
  });

  it.skipIf(!container)("does not log a failed statement when set alone before it", async () => {
    const { secret, log } = await failingStatementLog(true);
    expect(log).not.toContain(secret);
  });

  it.skipIf(!container)("keeps the token and the key out of the Postgres log", async () => {
    const channel = newChannel();
    const since = new Date(Date.now() - 1000);
    await insertChannel(testDb.db, KEY, channel);
    await findChannel(testDb.db, WRONG_KEY, {
      provider: channel.provider,
      externalId: channel.externalId,
    }).catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 300));

    const log = postgresLogsSince(container!, since);
    for (const secret of [TOKEN, KEY, WRONG_KEY]) expect(log).not.toContain(secret);
  });
});
