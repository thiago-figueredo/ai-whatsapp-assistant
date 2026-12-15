import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  businesses,
  channels,
  contacts,
  conversations,
  messages,
  workflows,
} from "../db/schema";
import { createTestDb, uniqueViolation } from "./db.utils";

let testDb: Awaited<ReturnType<typeof createTestDb>>;
const UNIQUE_VIOLATION = "23505";

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.close();
});

async function seedContact(suffix: string) {
  const { db } = testDb;
  const [business] = await db
    .insert(businesses)
    .values({
      name: `Business ${suffix}`,
      email: `${suffix}@example.com`,
      summary: "We sell things.",
      services: ["A"],
      assistant: { language: "en", guardrails: [] },
    })
    .returning();
  const [channel] = await db
    .insert(channels)
    .values({
      businessId: business!.id,
      provider: "datafy",
      externalId: `phone-${suffix}`,
      phoneNumber: "+5511000000000",
      providerToken: Buffer.from("encrypted"),
    })
    .returning();
  const [contact] = await db
    .insert(contacts)
    .values({ channelId: channel!.id, customerId: `customer-${suffix}` })
    .returning();
  return { business: business!, channel: channel!, contact: contact! };
}

describe("migrations", () => {
  it("create all tables", async () => {
    const rows = await testDb.db.execute<{ table_name: string }>(
      sql`select table_name from information_schema.tables where table_schema = 'public'`,
    );
    const names = rows.map((r) => r.table_name);
    for (const table of ["businesses", "channels", "workflows", "contacts", "conversations", "messages"]) {
      expect(names).toContain(table);
    }
  });

  it("enable pgcrypto", async () => {
    const rows = await testDb.db.execute<{ text: string }>(
      sql`select pgp_sym_decrypt(pgp_sym_encrypt('hello', 'key'), 'key') as text`,
    );
    expect(rows[0]!.text).toBe("hello");
  });

  it("store the provider token as bytea", async () => {
    const { channel } = await seedContact("bytea");
    expect(Buffer.isBuffer(channel.providerToken)).toBe(true);
  });
});

describe("unique rules", () => {
  it("reject a second workflow with the same slug for one business", async () => {
    const { business } = await seedContact("wf");
    const row = {
      businessId: business.id,
      slug: "sales",
      whenToUse: "x",
      completionMessage: "done",
    };
    await testDb.db.insert(workflows).values(row);
    expect(await uniqueViolation(testDb.db.insert(workflows).values(row))).toBe(UNIQUE_VIOLATION);
  });

  it("reject a second contact with the same customer id on one channel", async () => {
    const { channel } = await seedContact("ct");
    expect(
      await uniqueViolation(
        testDb.db.insert(contacts).values({ channelId: channel.id, customerId: "customer-ct" }),
      ),
    ).toBe(UNIQUE_VIOLATION);
  });

  it("reject a second channel with the same provider and external id", async () => {
    const { business } = await seedContact("ch");
    expect(
      await uniqueViolation(
        testDb.db.insert(channels).values({
          businessId: business.id,
          provider: "datafy",
          externalId: "phone-ch",
          phoneNumber: "+5511000000001",
          providerToken: Buffer.from("x"),
        }),
      ),
    ).toBe(UNIQUE_VIOLATION);
  });

  it("reject a duplicate message id in one conversation, but not in another", async () => {
    const { contact } = await seedContact("msg");
    const [first] = await testDb.db.insert(conversations).values({ contactId: contact.id }).returning();
    const message = { conversationId: first!.id, externalId: "wamid.1", sender: "customer" as const, body: "hi" };
    await testDb.db.insert(messages).values(message);
    expect(await uniqueViolation(testDb.db.insert(messages).values(message))).toBe(UNIQUE_VIOLATION);

    await testDb.db
      .update(conversations)
      .set({ endedAt: new Date() })
      .where(eq(conversations.id, first!.id));
    const [second] = await testDb.db.insert(conversations).values({ contactId: contact.id }).returning();
    await expect(
      testDb.db.insert(messages).values({ ...message, conversationId: second!.id }),
    ).resolves.toBeDefined();
  });

  it("allow only one open conversation for a contact", async () => {
    const { contact } = await seedContact("open");
    await testDb.db.insert(conversations).values({ contactId: contact.id });
    expect(
      await uniqueViolation(testDb.db.insert(conversations).values({ contactId: contact.id })),
    ).toBe(UNIQUE_VIOLATION);
  });

  it("allow a new conversation after the old one ended", async () => {
    const { contact } = await seedContact("ended");
    await testDb.db.insert(conversations).values({ contactId: contact.id, endedAt: new Date() });
    await expect(
      testDb.db.insert(conversations).values({ contactId: contact.id }),
    ).resolves.toBeDefined();
  });
});

describe("updated_at", () => {
  it("move forward on every table when a row changes", async () => {
    const { db } = testDb;
    const { business, channel, contact } = await seedContact("upd");
    const [workflow] = await db
      .insert(workflows)
      .values({ businessId: business.id, slug: "upd", whenToUse: "x", completionMessage: "done" })
      .returning();
    const [conversation] = await db.insert(conversations).values({ contactId: contact.id }).returning();
    const [message] = await db
      .insert(messages)
      .values({ conversationId: conversation!.id, externalId: "wamid.upd", sender: "customer", body: "hi" })
      .returning();

    const rows = [
      ["businesses", business.id],
      ["channels", channel.id],
      ["workflows", workflow!.id],
      ["contacts", contact.id],
      ["conversations", conversation!.id],
      ["messages", message!.id],
    ] as const;

    for (const [table, id] of rows) {
      const result = await db.execute<{ moved: boolean }>(
        sql`update ${sql.identifier(table)} set created_at = created_at where id = ${id} returning updated_at > created_at as moved`,
      );
      expect(result[0]!.moved, table).toBe(true);
    }
  });
});

describe("defaults", () => {
  it("start a message with 0 attempts and no answeredAt", async () => {
    const { contact } = await seedContact("def");
    const [conversation] = await testDb.db.insert(conversations).values({ contactId: contact.id }).returning();
    const [message] = await testDb.db
      .insert(messages)
      .values({ conversationId: conversation!.id, externalId: "wamid.d", sender: "customer", body: "hi" })
      .returning();
    expect(message!.attempts).toBe(0);
    expect(message!.answeredAt).toBeNull();
    expect(conversation!.collectedData).toEqual({});
  });
});
