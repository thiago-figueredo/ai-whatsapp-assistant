import type { Db, Executor } from "../client";
import { ChannelRepository } from "./channel.repository";
import { ContactRepository } from "./contact.repository";
import { ConversationRepository } from "./conversation.repository";
import { MessageRepository } from "./message.repository";

export class Repositories {
  readonly channels: ChannelRepository;
  readonly contacts: ContactRepository;
  readonly conversations: ConversationRepository;
  readonly messages: MessageRepository;

  constructor(executor: Executor) {
    this.channels = new ChannelRepository(executor);
    this.contacts = new ContactRepository(executor);
    this.conversations = new ConversationRepository(executor);
    this.messages = new MessageRepository(executor);
  }
}

export class UnitOfWork {
  constructor(private readonly db: Db) {}

  run<T>(work: (repositories: Repositories) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => work(new Repositories(tx)));
  }
}
