import { inspect } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ChannelRepository } from "../db/repositories/channel.repository";
import { buildNewChannel, createBusiness, PROVIDER_TOKEN } from "./factories";
import {
  failingStatementLog,
  KEY,
  postgresContainer,
  postgresLogsSince,
  waitForLogFlush,
  WRONG_KEY,
} from "./channels.utils";
import { createTestDb } from "./db.utils";

let testDb: Awaited<ReturnType<typeof createTestDb>>;
let businessId: string;
let channelRepository: ChannelRepository;

beforeAll(async () => {
  testDb = await createTestDb();
  businessId = (await createBusiness(testDb.db)).id;
  channelRepository = new ChannelRepository(testDb.db);
});

afterAll(async () => {
  await testDb.close();
});

describe("channel helpers", () => {
  it("reads back the token that was inserted", async () => {
    const channel = buildNewChannel({ businessId });
    await channelRepository.insert(KEY, channel);

    const found = await channelRepository.findWithToken(KEY, {
      provider: channel.provider,
      externalId: channel.externalId,
    });

    expect(found).toMatchObject({
      businessId,
      externalId: channel.externalId,
      phoneNumber: channel.phoneNumber,
      providerToken: PROVIDER_TOKEN,
    });
  });

  it("stores the token encrypted", async () => {
    const channel = buildNewChannel({ businessId });
    await channelRepository.insert(KEY, channel);

    const [row] = await testDb.client`
      SELECT provider_token FROM channels WHERE external_id = ${channel.externalId}`;

    expect(Buffer.from(row!.provider_token).includes(PROVIDER_TOKEN)).toBe(false);
  });

  it("returns undefined for an unknown channel", async () => {
    expect(
      await channelRepository.findWithToken(KEY, { provider: "datafy", externalId: "missing" }),
    ).toBeUndefined();
  });

  it("fails with a wrong key and does not expose the token or a key", async () => {
    const channel = buildNewChannel({ businessId });
    await channelRepository.insert(KEY, channel);

    const error = await channelRepository.findWithToken(WRONG_KEY, {
      provider: channel.provider,
      externalId: channel.externalId,
    }).then(
      () => expect.fail("findWithToken did not fail"),
      (reason) => reason as Error,
    );

    expect(error.message).toMatch(/Wrong key or corrupt data/);
    const text = `${error.message}\n${inspect(error, { depth: 10 })}`;
    for (const secret of [PROVIDER_TOKEN, KEY, WRONG_KEY]) expect(text).not.toContain(secret);
  });

  it("does not expose the token or the key when an insert fails", async () => {
    const channel = buildNewChannel({ businessId });
    await channelRepository.insert(KEY, channel);

    const error = await channelRepository.insert(KEY, channel).then(
      () => expect.fail("insert did not fail"),
      (reason) => reason as Error,
    );

    const text = `${error.message}\n${inspect(error, { depth: 10 })}`;
    for (const secret of [PROVIDER_TOKEN, KEY]) expect(text).not.toContain(secret);
  });
});

describe("log_min_error_statement", () => {
  const container = postgresContainer();

  it.skipIf(!container)("logs a failed statement by default", async () => {
    const { secret, log } = await failingStatementLog(testDb.client, container!, false);
    expect(log).toContain(secret);
  });

  it.skipIf(!container)("does not log a failed statement when set alone before it", async () => {
    const { secret, log } = await failingStatementLog(testDb.client, container!, true);
    expect(log).not.toContain(secret);
  });

  it.skipIf(!container)("keeps the token and the key out of the Postgres log", async () => {
    const channel = buildNewChannel({ businessId });
    const since = new Date(Date.now() - 1000);
    await channelRepository.insert(KEY, channel);
    await channelRepository.findWithToken(WRONG_KEY, {
      provider: channel.provider,
      externalId: channel.externalId,
    }).catch(() => {});
    await waitForLogFlush();

    const log = postgresLogsSince(container!, since);
    for (const secret of [PROVIDER_TOKEN, KEY, WRONG_KEY]) expect(log).not.toContain(secret);
  });
});
