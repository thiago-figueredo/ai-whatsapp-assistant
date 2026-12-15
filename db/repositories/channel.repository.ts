import { and, eq, sql } from "drizzle-orm";
import type { Executor } from "../client";
import { channels } from "../schema";

export type NewChannel = {
  businessId: string;
  provider: string;
  externalId: string;
  phoneNumber: string;
  providerToken: string;
};

type ChannelKey = { provider: string; externalId: string };

// Drizzle puts the query parameters (token and key) in the error message. Keep only the Postgres error.
function withoutParameters(error: unknown): Error {
  let root = error;
  while (root instanceof Error && root.cause) root = root.cause;
  const message = root instanceof Error ? root.message : "unknown error";
  return new Error(`Channel query failed: ${message}`, { cause: root });
}

export class ChannelRepository {
  constructor(private readonly db: Executor) {}

  insert(key: string, { providerToken, ...channel }: NewChannel) {
    return this.inSilentTransaction(async (tx) => {
      await tx.insert(channels).values({
        ...channel,
        providerToken: sql`pgp_sym_encrypt(${providerToken}, ${key})`,
      });
    });
  }

  findWithToken(key: string, { provider, externalId }: ChannelKey) {
    return this.inSilentTransaction(async (tx) => {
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

  async findId({ provider, externalId }: ChannelKey) {
    const [channel] = await this.db
      .select({ id: channels.id })
      .from(channels)
      .where(and(eq(channels.provider, provider), eq(channels.externalId, externalId)));
    return channel?.id;
  }

  // A failed statement must not reach the Postgres log with the token or the key.
  // SET LOCAL lives only in this transaction, so it does not change the pooled connection.
  private async inSilentTransaction<T>(run: (tx: Executor) => Promise<T>): Promise<T> {
    try {
      return await this.db.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL log_min_error_statement = 'panic'`);
        return run(tx);
      });
    } catch (error) {
      throw withoutParameters(error);
    }
  }
}
