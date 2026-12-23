import { traceRepository } from "../../lib/telemetry";
import type { Db, Executor } from "../client";
import { WorkflowRepository } from "./workflow.repository";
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
  readonly workflows: WorkflowRepository;

  constructor(executor: Executor) {
    this.channels = traceRepository(new ChannelRepository(executor));
    this.contacts = traceRepository(new ContactRepository(executor));
    this.conversations = traceRepository(new ConversationRepository(executor));
    this.messages = traceRepository(new MessageRepository(executor));
    this.outbox = traceRepository(new OutboxRepository(executor));
    this.replyQueue = traceRepository(new ReplyQueueRepository(executor));
    this.workflows = traceRepository(new WorkflowRepository(executor));
  }
}

export class UnitOfWork {
  constructor(private readonly db: Db) {}

  run<T>(work: (repositories: Repositories) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => work(new Repositories(tx)));
  }
}
