import type { Db } from "../../db/client";
import { businesses } from "../../db/schema";
import { nextSequence } from "./sequence";

type NewBusiness = typeof businesses.$inferInsert;

export function buildBusiness(overrides: Partial<NewBusiness> = {}): NewBusiness {
  const n = nextSequence();
  return {
    name: `Business ${n}`,
    email: `business-${n}@example.com`,
    summary: "We sell things.",
    services: ["A"],
    aiAssistant: { language: "en", guardrails: [] },
    ...overrides,
  };
}

export async function createBusiness(db: Db, overrides: Partial<NewBusiness> = {}) {
  const [business] = await db.insert(businesses).values(buildBusiness(overrides)).returning();
  return business!;
}
