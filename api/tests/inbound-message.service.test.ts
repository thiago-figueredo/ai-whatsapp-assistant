import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { UnitOfWork } from "../db/repositories/unit-of-work";
import { InboundMessageService } from "../services/inbound-message.service";
import { createTestDb } from "./db.utils";
import { createChannel, createContact, createConversation, createMessage } from "./factories";
import {
  allContacts,
  allConversations,
  allMessages,
  buildWhatsappEvent,
  contactById,
  conversationOf,
  HOUR_MS,
} from "./inbound-message.utils";
import { logger } from "../lib/logger";

let testDb: Awaited<ReturnType<typeof createTestDb>>;
let service: InboundMessageService;

beforeAll(async () => {
  testDb = await createTestDb();
  service = new InboundMessageService(new UnitOfWork(testDb.db));
});

afterAll(() => testDb.close());

const NOW = new Date("2026-12-15T12:00:00Z");
const conversationsOf = async (contactId: string) =>
  (await allConversations(testDb.db)).filter((c) => c.contactId === contactId);
const hoursBefore = (hours: number) => new Date(NOW.getTime() - hours * HOUR_MS);

describe("InboundMessageService with allowed phones", () => {
  const restricted = () => new InboundMessageService(new UnitOfWork(testDb.db), ["5599"]);
  const rowCounts = async () => [
    (await allContacts(testDb.db)).length,
    (await allConversations(testDb.db)).length,
    (await allMessages(testDb.db)).length,
  ];

  it.each([
    ["an allowed customer", {}],
    ["a team echo to an allowed customer", { sender: "team" as const, fromPhone: "5511", toPhone: "5599" }],
  ])("saves the message of %s", async (_, overrides) => {
    const channel = await createChannel(testDb.db);
    const event = buildWhatsappEvent({ channelExternalId: channel.externalId, ...overrides });

    expect(await restricted().saveEvent(event, NOW)).toBe("saved");
  });

  it.each([
    ["another customer", { fromPhone: "5500" }],
    ["a customer without a phone", { fromPhone: null }],
    ["a team echo to another customer", { sender: "team" as const, fromPhone: "5599", toPhone: "5500" }],
  ])("writes nothing for %s", async (_, overrides) => {
    const channel = await createChannel(testDb.db);
    const event = buildWhatsappEvent({ channelExternalId: channel.externalId, ...overrides });
    const before = await rowCounts();

    expect(await restricted().saveEvent(event, NOW)).toBe("not_allowed");
    expect(await rowCounts()).toEqual(before);
  });
});

describe("InboundMessageService.saveEvent", () => {
  it("saves the message of a new customer in a new contact and conversation", async () => {
    const channel = await createChannel(testDb.db);
    const event = buildWhatsappEvent({ channelExternalId: channel.externalId, customerId: "new-customer" });

    expect(await service.saveEvent(event, NOW)).toBe("saved");

    const [contact] = (await allContacts(testDb.db)).filter((c) => c.customerId === "new-customer");
    expect(contact).toMatchObject({ channelId: channel.id, phone: event.fromPhone });
    const [conversation] = (await allConversations(testDb.db)).filter((c) => c.contactId === contact!.id);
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

    await service.saveEvent(event, NOW);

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

    await service.saveEvent(first, NOW);
    await service.saveEvent(second, later);

    const messagesOfCustomer = (await allMessages(testDb.db)).filter((m) =>
      [first.externalId, second.externalId].includes(m.externalId ?? ""),
    );
    const conversationIds = new Set(messagesOfCustomer.map((m) => m.conversationId));
    expect(conversationIds.size).toBe(1);
    const conversation = await conversationOf(testDb.db, [...conversationIds][0]!);
    expect(conversation.processAt).toEqual(new Date(later.getTime() + 10_000));
  });

  it("ignores a duplicate delivery", async () => {
    const channel = await createChannel(testDb.db);
    const event = buildWhatsappEvent({ channelExternalId: channel.externalId });
    await service.saveEvent(event, NOW);

    const later = new Date(NOW.getTime() + 5_000);
    expect(await service.saveEvent(event, later)).toBe("duplicate");

    const saved = (await allMessages(testDb.db)).filter((m) => m.externalId === event.externalId);
    expect(saved).toHaveLength(1);
    const conversation = await conversationOf(testDb.db, saved[0]!.conversationId);
    expect(conversation.processAt).toEqual(new Date(NOW.getTime() + 10_000));
  });

  it("ignores a duplicate that arrives after the conversation was closed", async () => {
    const channel = await createChannel(testDb.db);
    const event = buildWhatsappEvent({ channelExternalId: channel.externalId });
    await service.saveEvent(event, hoursBefore(30));
    await service.saveEvent(buildWhatsappEvent({ channelExternalId: channel.externalId }), NOW);

    expect(await service.saveEvent(event, NOW)).toBe("duplicate");
  });

  it("keeps the open conversation when the last message is newer than 24 hours", async () => {
    const channel = await createChannel(testDb.db);
    const contact = await createContact(testDb.db, { channelId: channel.id });
    const open = await createConversation(testDb.db, { contactId: contact.id, lastMessageAt: hoursBefore(23) });
    const event = buildWhatsappEvent({ channelExternalId: channel.externalId, customerId: contact.customerId });

    await service.saveEvent(event, NOW);

    const [message] = (await allMessages(testDb.db)).filter((m) => m.externalId === event.externalId);
    expect(message!.conversationId).toBe(open.id);
    expect(await conversationsOf(contact.id)).toHaveLength(1);
  });

  it("opens a new conversation after 24 hours", async () => {
    const channel = await createChannel(testDb.db);
    const contact = await createContact(testDb.db, { channelId: channel.id });
    const old = await createConversation(testDb.db, { contactId: contact.id, lastMessageAt: hoursBefore(25) });
    await createMessage(testDb.db, { conversationId: old.id });
    const event = buildWhatsappEvent({ channelExternalId: channel.externalId, customerId: contact.customerId });

    await service.saveEvent(event, NOW);

    const [message] = (await allMessages(testDb.db)).filter((m) => m.externalId === event.externalId);
    expect(message!.conversationId).not.toBe(old.id);
    expect(await conversationsOf(contact.id)).toHaveLength(2);
  });

  it("uses one contact for two messages of the same customer", async () => {
    const channel = await createChannel(testDb.db);
    const customerId = "repeat-customer";

    await service.saveEvent(buildWhatsappEvent({ channelExternalId: channel.externalId, customerId }), NOW);
    await service.saveEvent(buildWhatsappEvent({ channelExternalId: channel.externalId, customerId }), NOW);

    expect((await allContacts(testDb.db)).filter((c) => c.customerId === customerId)).toHaveLength(1);
  });

  it("saves two simultaneous first messages in one conversation", async () => {
    const channel = await createChannel(testDb.db);
    const customerId = "race-customer";
    const events = [1, 2, 3].map(() =>
      buildWhatsappEvent({ channelExternalId: channel.externalId, customerId }),
    );

    await Promise.all(events.map((event) => service.saveEvent(event, NOW)));

    const saved = (await allMessages(testDb.db)).filter((m) =>
      events.some((e) => e.externalId === m.externalId),
    );
    expect(saved).toHaveLength(3);
    expect(new Set(saved.map((m) => m.conversationId)).size).toBe(1);
  });

  it("returns unknown_channel and saves nothing for an unknown phone number id", async () => {
    const before = (await allMessages(testDb.db)).length;

    const result = await service.saveEvent(buildWhatsappEvent({ channelExternalId: "UNKNOWN" }), NOW);

    expect(result).toBe("unknown_channel");
    expect(await allMessages(testDb.db)).toHaveLength(before);
  });

  it("uses the latest conversation when the contact has more than one", async () => {
    const channel = await createChannel(testDb.db);
    const contact = await createContact(testDb.db, { channelId: channel.id });
    await createConversation(testDb.db, { contactId: contact.id, lastMessageAt: hoursBefore(60) });
    const latest = await createConversation(testDb.db, { contactId: contact.id, lastMessageAt: hoursBefore(2) });
    const event = buildWhatsappEvent({ channelExternalId: channel.externalId, customerId: contact.customerId });

    await service.saveEvent(event, NOW);

    const [message] = (await allMessages(testDb.db)).filter((m) => m.externalId === event.externalId);
    expect(message!.conversationId).toBe(latest.id);
  });

  it("saves a team echo as a team message and starts the human stage", async () => {
    const channel = await createChannel(testDb.db);
    const contact = await createContact(testDb.db, { channelId: channel.id });
    const echo = buildWhatsappEvent({
      channelExternalId: channel.externalId,
      sender: "team",
      customerId: contact.customerId,
    });

    expect(await service.saveEvent(echo, NOW)).toBe("saved");

    const [message] = (await allMessages(testDb.db)).filter((m) => m.externalId === echo.externalId);
    expect(message).toMatchObject({ sender: "team", body: echo.body });
    expect((await contactById(testDb.db, contact.id)).humanTakeoverAt).toEqual(NOW);
  });

  it("does not schedule a reply for a team echo", async () => {
    const channel = await createChannel(testDb.db);
    const echo = buildWhatsappEvent({ channelExternalId: channel.externalId, sender: "team" });

    await service.saveEvent(echo, NOW);

    const [message] = (await allMessages(testDb.db)).filter((m) => m.externalId === echo.externalId);
    expect((await conversationOf(testDb.db, message!.conversationId)).processAt).toBeNull();
  });

  it("keeps the first takeover time when the team writes again", async () => {
    const channel = await createChannel(testDb.db);
    const taken = hoursBefore(3);
    const contact = await createContact(testDb.db, { channelId: channel.id, humanTakeoverAt: taken });
    const echo = buildWhatsappEvent({
      channelExternalId: channel.externalId,
      sender: "team",
      customerId: contact.customerId,
    });

    await service.saveEvent(echo, NOW);

    expect((await contactById(testDb.db, contact.id)).humanTakeoverAt).toEqual(taken);
  });

  it("ignores the echo of a message the bot sent", async () => {
    const channel = await createChannel(testDb.db);
    const contact = await createContact(testDb.db, { channelId: channel.id });
    const conversation = await createConversation(testDb.db, { contactId: contact.id, lastMessageAt: NOW });
    const sent = await createMessage(testDb.db, { conversationId: conversation.id, sender: "bot" });
    const echo = buildWhatsappEvent({
      channelExternalId: channel.externalId,
      sender: "team",
      customerId: contact.customerId,
      externalId: sent.externalId!,
    });

    expect(await service.saveEvent(echo, NOW)).toBe("duplicate");

    expect((await contactById(testDb.db, contact.id)).humanTakeoverAt).toBeNull();
    expect((await allMessages(testDb.db)).filter((m) => m.externalId === sent.externalId)).toHaveLength(1);
  });

  it("creates the contact from the echo phone when the customer is new", async () => {
    const channel = await createChannel(testDb.db);
    const echo = buildWhatsappEvent({
      channelExternalId: channel.externalId,
      sender: "team",
      customerId: "echo-first",
      fromPhone: "5511",
      toPhone: "5599",
    });

    await service.saveEvent(echo, NOW);

    const [contact] = (await allContacts(testDb.db)).filter((c) => c.customerId === "echo-first");
    expect(contact).toMatchObject({ phone: "5599", humanTakeoverAt: NOW });
  });

  it("keeps the human stage in a new conversation after 24 hours", async () => {
    const channel = await createChannel(testDb.db);
    const taken = hoursBefore(40);
    const contact = await createContact(testDb.db, { channelId: channel.id, humanTakeoverAt: taken });
    await createConversation(testDb.db, { contactId: contact.id, lastMessageAt: hoursBefore(30) });
    const event = buildWhatsappEvent({ channelExternalId: channel.externalId, customerId: contact.customerId });

    await service.saveEvent(event, NOW);

    expect(await conversationsOf(contact.id)).toHaveLength(2);
    expect((await contactById(testDb.db, contact.id)).humanTakeoverAt).toEqual(taken);
  });
});

describe("InboundMessageService.processEvents", () => {
  it("counts the saved customer and team messages", async () => {
    const channel = await createChannel(testDb.db);
    const first = buildWhatsappEvent({ channelExternalId: channel.externalId });
    const echo = buildWhatsappEvent({ channelExternalId: channel.externalId, sender: "team" });
    const unknown = buildWhatsappEvent({ channelExternalId: "UNKNOWN" });
    const error = vi.spyOn(logger, "error").mockImplementation(() => {});

    const saved = await service.processEvents([first, first, echo, unknown], NOW);

    expect(saved).toBe(2);
    expect(error).toHaveBeenCalledWith(
      expect.objectContaining({ event: "inbound.unknown_channel_config" }),
      "No channel for phone number id UNKNOWN. Set channels.external_id to this value.",
    );
    error.mockRestore();
  });
});
