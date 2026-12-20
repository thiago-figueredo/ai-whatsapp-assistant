import { eq } from "drizzle-orm";
import { vi } from "vitest";
import type { Db } from "../db/client";
import { workflows } from "../db/schema";
import { buildWorkflow } from "./factories";
import { SECRET } from "./webhook.utils";

export const ADMIN_KEY = "test-admin-key-0123456789-abcdefghij";

export function stubApiEnv(databaseUrl: string) {
  vi.stubEnv("WHATSAPP_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "fake");
  vi.stubEnv("DATABASE_URL", databaseUrl);
  vi.stubEnv("CREDENTIALS_ENCRYPTION_KEY", "workflow-test-key-0123456789-abcdefghij");
  vi.stubEnv("DATAFY_BASE_URL", "http://localhost:1/v1");
  vi.stubEnv("ADMIN_API_KEY", ADMIN_KEY);
}

export function buildWorkflowBody(overrides: Parameters<typeof buildWorkflow>[0]) {
  return buildWorkflow({
    intakeFields: [{ key: "plan", label: "Plan", type: "choice", options: ["Basic", "Pro"], example: "Pro" }],
    ...overrides,
  });
}

export function workflowRequest(method: "POST" | "PUT", path: string, body: unknown, key: string | null = ADMIN_KEY) {
  return new Request(`http://localhost${path}`, {
    method,
    headers: { "content-type": "application/json", ...(key !== null && { "x-admin-key": key }) },
    body: JSON.stringify(body),
  });
}

export const workflowsOf = (db: Db, businessId: string) =>
  db.select().from(workflows).where(eq(workflows.businessId, businessId));
