import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { saveInboundEvent } from "../services/inbound-message.service";
import { createTestDb } from "./db.utils";
import { createChannel, createContact, createConversation, createMessage } from "./factories";
import {
  allContacts,
  allConversations,
  allMessages,
  buildWhatsappEvent,
  conversationOf,
  HOUR_MS,
} from "./inbound-message.utils";

let testDb: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(() => testDb.close());

const NOW = new Date("2026-12-15T12:00:00Z");
const hoursBefore = (hours: number) => new Date(NOW.getTime() - hours * HOUR_MS);

describe("saveInboundEvent", () => {
  it("saves the message of a new customer in a new contact and conversation", async () => {
    const channel = await createChannel(testDb.db);
    const event = buildWhatsappEvent({ channelExternalId: channel.externalId, customerId: "new-customer" });

    expect(await saveInboundEvent(testDb.db, event, NOW)).toBe("saved");

    const [contact] = (await allContacts(testDb.db)).filter((c) => c.customerId === "new-customer");
    expect(contact).toMatchObject({ channelId: channel.id, phone: event.fromPhone });
    const [conversation] = (await allConversations(testDb.db)).filter((c) => c.contactId === contact!.id);
    expect(conversation!.endedAt).toBeNull();
    const [message] = (await allMessages(testDb.db)).filter((m) => m.externalId === event.externalId);
    expect(message).toMatchObject({
      conversationId: conversation!.id,
      sender: "customer",
      body: event.body,
      fromPhone: event.fromPhone,
      toPhone: event.toPhone,
    });
  });

  it("sets processAt 10 seconds after the message", async () => {
    const channel = await createChannel(testDb.db);
    const event = buildWhatsappEvent({ channelExternalId: channel.externalId });

    await saveInboundEvent(testDb.db, event, NOW);

    const [message] = (await allMessages(testDb.db)).filter((m) => m.externalId === event.externalId);
    const conversation = await conversationOf(testDb.db, message!.conversationId);
    expect(conversation.processAt).toEqual(new Date(NOW.getTime() + 10_000));
    expect(conversation.lastMessageAt).toEqual(NOW);
  });

  it("moves processAt when a second message arrives", async () => {
    const channel = await createChannel(testDb.db);
    const first = buildWhatsappEvent({ channelExternalId: channel.externalId });
    const second = buildWhatsappEvent({ channelExternalId: channel.externalId });
    const later = new Date(NOW.getTime() + 4_000);

    await saveInboundEvent(testDb.db, first, NOW);
    await saveInboundEvent(testDb.db, second, later);

    const messagesOfCustomer = (await allMessages(testDb.db)).filter((m) =>
      [first.externalId, second.externalId].includes(m.externalId),
    );
    const conversationIds = new Set(messagesOfCustomer.map((m) => m.conversationId));
    expect(conversationIds.size).toBe(1);
    const conversation = await conversationOf(testDb.db, [...conversationIds][0]!);
    expect(conversation.processAt).toEqual(new Date(later.getTime() + 10_000));
  });

  it("ignores a duplicate delivery", async () => {
    const channel = await createChannel(testDb.db);
    const event = buildWhatsappEvent({ channelExternalId: channel.externalId });
    await saveInboundEvent(testDb.db, event, NOW);

    const later = new Date(NOW.getTime() + 5_000);
    expect(await saveInboundEvent(testDb.db, event, later)).toBe("duplicate");

    const saved = (await allMessages(testDb.db)).filter((m) => m.externalId === event.externalId);
    expect(saved).toHaveLength(1);
    const conversation = await conversationOf(testDb.db, saved[0]!.conversationId);
    expect(conversation.processAt).toEqual(new Date(NOW.getTime() + 10_000));
  });

  it("ignores a duplicate that arrives after the conversation was closed", async () => {
    const channel = await createChannel(testDb.db);
    const event = buildWhatsappEvent({ channelExternalId: channel.externalId });
    await saveInboundEvent(testDb.db, event, hoursBefore(30));
    await saveInboundEvent(testDb.db, buildWhatsappEvent({ channelExternalId: channel.externalId }), NOW);

    expect(await saveInboundEvent(testDb.db, event, NOW)).toBe("duplicate");
  });

  it("keeps the open conversation when the last message is newer than 24 hours", async () => {
    const channel = await createChannel(testDb.db);
    const contact = await createContact(testDb.db, { channelId: channel.id });
    const open = await createConversation(testDb.db, { contactId: contact.id, lastMessageAt: hoursBefore(23) });
    const event = buildWhatsappEvent({ channelExternalId: channel.externalId, customerId: contact.customerId });

    await saveInboundEvent(testDb.db, event, NOW);

    const [message] = (await allMessages(testDb.db)).filter((m) => m.externalId === event.externalId);
    expect(message!.conversationId).toBe(open.id);
    expect((await conversationOf(testDb.db, open.id)).endedAt).toBeNull();
  });

  it("closes the old conversation and opens a new one after 24 hours", async () => {
    const channel = await createChannel(testDb.db);
    const contact = await createContact(testDb.db, { channelId: channel.id });
    const old = await createConversation(testDb.db, { contactId: contact.id, lastMessageAt: hoursBefore(25) });
    await createMessage(testDb.db, { conversationId: old.id });
    const event = buildWhatsappEvent({ channelExternalId: channel.externalId, customerId: contact.customerId });

    await saveInboundEvent(testDb.db, event, NOW);

    expect((await conversationOf(testDb.db, old.id)).endedAt).not.toBeNull();
    const [message] = (await allMessages(testDb.db)).filter((m) => m.externalId === event.externalId);
    expect(message!.conversationId).not.toBe(old.id);
    expect((await conversationOf(testDb.db, message!.conversationId)).endedAt).toBeNull();
  });

  it("uses one contact for two messages of the same customer", async () => {
    const channel = await createChannel(testDb.db);
    const customerId = "repeat-customer";

    await saveInboundEvent(testDb.db, buildWhatsappEvent({ channelExternalId: channel.externalId, customerId }), NOW);
    await saveInboundEvent(testDb.db, buildWhatsappEvent({ channelExternalId: channel.externalId, customerId }), NOW);

    expect((await allContacts(testDb.db)).filter((c) => c.customerId === customerId)).toHaveLength(1);
  });

  it("saves two simultaneous first messages in one conversation", async () => {
    const channel = await createChannel(testDb.db);
    const customerId = "race-customer";
    const events = [1, 2, 3].map(() =>
      buildWhatsappEvent({ channelExternalId: channel.externalId, customerId }),
    );

    await Promise.all(events.map((event) => saveInboundEvent(testDb.db, event, NOW)));

    const saved = (await allMessages(testDb.db)).filter((m) =>
      events.some((e) => e.externalId === m.externalId),
    );
    expect(saved).toHaveLength(3);
    expect(new Set(saved.map((m) => m.conversationId)).size).toBe(1);
  });

  it("returns unknown_channel and saves nothing for an unknown phone number id", async () => {
    const before = (await allMessages(testDb.db)).length;

    const result = await saveInboundEvent(testDb.db, buildWhatsappEvent({ channelExternalId: "UNKNOWN" }), NOW);

    expect(result).toBe("unknown_channel");
    expect(await allMessages(testDb.db)).toHaveLength(before);
  });

  it("does not save a team echo", async () => {
    const channel = await createChannel(testDb.db);
    const event = buildWhatsappEvent({ channelExternalId: channel.externalId, sender: "team" });

    expect(await saveInboundEvent(testDb.db, event, NOW)).toBe("ignored");
    expect((await allMessages(testDb.db)).filter((m) => m.externalId === event.externalId)).toHaveLength(0);
  });
});
