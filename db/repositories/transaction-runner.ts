import type { Db, Executor } from "../client";
import { ChannelRepository } from "./channel.repository";
import { ContactRepository } from "./contact.repository";
import { ConversationRepository } from "./conversation.repository";
import { MessageRepository } from "./message.repository";
import { OutboxRepository } from "./outbox.repository";
import { ReplyQueueRepository } from "./reply-queue.repository";

export class Repositories {
  readonly channels: ChannelRepository;
  readonly contacts: ContactRepository;
  readonly conversations: ConversationRepository;
  readonly messages: MessageRepository;
  readonly outbox: OutboxRepository;
  readonly replyQueue: ReplyQueueRepository;

  constructor(executor: Executor) {
    this.channels = new ChannelRepository(executor);
    this.contacts = new ContactRepository(executor);
    this.conversations = new ConversationRepository(executor);
    this.messages = new MessageRepository(executor);
    this.outbox = new OutboxRepository(executor);
    this.replyQueue = new ReplyQueueRepository(executor);
  }
}

export class TransactionRunner {
  constructor(private readonly db: Db) {}

  run<T>(work: (repositories: Repositories) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => work(new Repositories(tx)));
  }
}
