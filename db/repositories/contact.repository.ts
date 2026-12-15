import { and, eq } from "drizzle-orm";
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
      .select({ id: contacts.id })
      .from(contacts)
      .where(and(eq(contacts.channelId, channelId), eq(contacts.customerId, customerId)))
      .for("update");
    return contact;
  }
}
