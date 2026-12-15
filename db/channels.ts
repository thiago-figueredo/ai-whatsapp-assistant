import { and, eq, sql } from "drizzle-orm";
import type { Db } from "./client";
import { channels } from "./schema";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type NewChannel = {
  businessId: string;
  provider: string;
  externalId: string;
  phoneNumber: string;
  providerToken: string;
};

// Drizzle puts the query parameters (token and key) in the error message. Keep only the Postgres error.
function withoutParameters(error: unknown): Error {
  let root = error;
  while (root instanceof Error && root.cause) root = root.cause;
  const message = root instanceof Error ? root.message : "unknown error";
  return new Error(`Channel query failed: ${message}`, { cause: root });
}

// A failed statement must not reach the Postgres log with the token or the key.
// SET LOCAL lives only in this transaction, so it does not change the pooled connection.
async function inSilentTransaction<T>(db: Db, run: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL log_min_error_statement = 'panic'`);
      return run(tx);
    });
  } catch (error) {
    throw withoutParameters(error);
  }
}

export function insertChannel(db: Db, key: string, { providerToken, ...channel }: NewChannel) {
  return inSilentTransaction(db, async (tx) => {
    await tx.insert(channels).values({
      ...channel,
      providerToken: sql`pgp_sym_encrypt(${providerToken}, ${key})`,
    });
  });
}

export function findChannel(
  db: Db,
  key: string,
  { provider, externalId }: { provider: string; externalId: string },
) {
  return inSilentTransaction(db, async (tx) => {
    const [channel] = await tx
      .select({
        id: channels.id,
        businessId: channels.businessId,
        provider: channels.provider,
        externalId: channels.externalId,
        phoneNumber: channels.phoneNumber,
        providerToken: sql<string>`pgp_sym_decrypt(${channels.providerToken}, ${key})`,
      })
      .from(channels)
      .where(and(eq(channels.provider, provider), eq(channels.externalId, externalId)));
    return channel;
  });
}
