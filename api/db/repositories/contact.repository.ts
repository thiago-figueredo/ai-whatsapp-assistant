import { and, eq, isNull } from "drizzle-orm";
import type { Executor } from "../client";
import { contacts } from "../schema";

type ContactKey = { channelId: string; customerId: string };

export class ContactRepository {
  constructor(private readonly db: Executor) {}

  async createIfMissing({ phone, ...key }: ContactKey & { phone: string | null }) {
    await this.db.insert(contacts).values({ ...key, phone }).onConflictDoNothing();
  }

  async findForUpdate({ channelId, customerId }: ContactKey) {
    const [contact] = await this.db
      .select({ id: contacts.id, humanTakeoverAt: contacts.humanTakeoverAt })
      .from(contacts)
      .where(and(eq(contacts.channelId, channelId), eq(contacts.customerId, customerId)))
      .for("update");
    return contact;
  }

  async startHumanTakeover(id: string, at: Date) {
    await this.db
      .update(contacts)
      .set({ humanTakeoverAt: at })
      .where(and(eq(contacts.id, id), isNull(contacts.humanTakeoverAt)));
  }
}
