import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { channels, contacts, conversations, messages, workflows } from "../db/schema";
import { createTestDb, uniqueViolation } from "./db.utils";
import {
  buildChannel,
  buildContact,
  buildMessage,
  buildWorkflow,
  createBusiness,
  createChannel,
  createContact,
  createConversation,
  createMessage,
  createWorkflow,
} from "./factories";

let testDb: Awaited<ReturnType<typeof createTestDb>>;
const UNIQUE_VIOLATION = "23505";

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.close();
});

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
    const channel = await createChannel(testDb.db);
    expect(Buffer.isBuffer(channel.providerToken)).toBe(true);
  });
});

describe("unique rules", () => {
  it("reject a second workflow with the same slug for one business", async () => {
    const workflow = await createWorkflow(testDb.db);
    const row = buildWorkflow({ businessId: workflow.businessId, slug: workflow.slug });
    expect(await uniqueViolation(testDb.db.insert(workflows).values(row))).toBe(UNIQUE_VIOLATION);
  });

  it("reject a second contact with the same customer id on one channel", async () => {
    const contact = await createContact(testDb.db);
    const duplicate = buildContact({ channelId: contact.channelId, customerId: contact.customerId });
    expect(await uniqueViolation(testDb.db.insert(contacts).values(duplicate))).toBe(UNIQUE_VIOLATION);
  });

  it("reject a second channel with the same provider and external id", async () => {
    const channel = await createChannel(testDb.db);
    const duplicate = buildChannel({
      businessId: channel.businessId,
      provider: channel.provider,
      externalId: channel.externalId,
    });
    expect(await uniqueViolation(testDb.db.insert(channels).values(duplicate))).toBe(UNIQUE_VIOLATION);
  });

  it("reject a duplicate message id in one conversation, but not in another", async () => {
    const first = await createConversation(testDb.db);
    const message = await createMessage(testDb.db, { conversationId: first.id });
    const duplicate = buildMessage({ conversationId: first.id, externalId: message.externalId });
    expect(await uniqueViolation(testDb.db.insert(messages).values(duplicate))).toBe(UNIQUE_VIOLATION);

    await testDb.db
      .update(conversations)
      .set({ endedAt: new Date() })
      .where(eq(conversations.id, first.id));
    const second = await createConversation(testDb.db, { contactId: first.contactId });
    await expect(
      testDb.db.insert(messages).values({ ...duplicate, conversationId: second.id }),
    ).resolves.toBeDefined();
  });

  it("allow only one open conversation for a contact", async () => {
    const open = await createConversation(testDb.db);
    expect(
      await uniqueViolation(testDb.db.insert(conversations).values({ contactId: open.contactId })),
    ).toBe(UNIQUE_VIOLATION);
  });

  it("allow a new conversation after the old one ended", async () => {
    const ended = await createConversation(testDb.db, { endedAt: new Date() });
    await expect(
      testDb.db.insert(conversations).values({ contactId: ended.contactId }),
    ).resolves.toBeDefined();
  });
});

describe("updated_at", () => {
  it("move forward on every table when a row changes", async () => {
    const { db } = testDb;
    const business = await createBusiness(db);
    const channel = await createChannel(db, { businessId: business.id });
    const workflow = await createWorkflow(db, { businessId: business.id });
    const contact = await createContact(db, { channelId: channel.id });
    const conversation = await createConversation(db, { contactId: contact.id });
    const message = await createMessage(db, { conversationId: conversation.id });

    const rows = [
      ["businesses", business.id],
      ["channels", channel.id],
      ["workflows", workflow.id],
      ["contacts", contact.id],
      ["conversations", conversation.id],
      ["messages", message.id],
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
    const conversation = await createConversation(testDb.db);
    const message = await createMessage(testDb.db, { conversationId: conversation.id });
    expect(message.attempts).toBe(0);
    expect(message.answeredAt).toBeNull();
    expect(conversation.collectedData).toEqual({});
  });
});
