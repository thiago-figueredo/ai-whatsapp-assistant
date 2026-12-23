import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDb } from "./db.utils";
import { createBusiness, createWorkflow } from "./factories";
import { logger } from "../lib/logger";
import { ADMIN_KEY, buildWorkflowBody, stubApiEnv, workflowRequest, workflowsOf } from "./workflow-api.utils";

let testDb: Awaited<ReturnType<typeof createTestDb>>;
let app: (typeof import("../src/index"))["app"];

beforeAll(async () => {
  testDb = await createTestDb();
  stubApiEnv(testDb.url);
  vi.spyOn(logger, "error").mockImplementation(() => {});
  ({ app } = await import("../src/index"));
});

afterAll(async () => {
  await testDb.close();
  vi.unstubAllEnvs();
});

const send = (...args: Parameters<typeof workflowRequest>) => app.handle(workflowRequest(...args));

describe("POST /workflows", () => {
  it("creates a workflow", async () => {
    const business = await createBusiness(testDb.db);
    const body = buildWorkflowBody({ businessId: business.id });

    const response = await send("POST", "/workflows", body);

    expect(response.status).toBe(201);
    const [row] = await workflowsOf(testDb.db, business.id);
    expect(await response.json()).toEqual({ id: row!.id });
    expect(row).toMatchObject(body);
  });

  it.each([
    ["no key", null],
    ["a wrong key", "x".repeat(ADMIN_KEY.length)],
  ])("rejects %s", async (_, key) => {
    const business = await createBusiness(testDb.db);

    const response = await send("POST", "/workflows", buildWorkflowBody({ businessId: business.id }), key);

    expect(response.status).toBe(401);
    expect(await workflowsOf(testDb.db, business.id)).toEqual([]);
  });

  it.each([
    ["an unknown field type", { intakeFields: [{ key: "a", label: "A", type: "phone", example: "" }] }],
    ["a title over 20 characters", { title: "a".repeat(21) }],
    ["no title", { title: undefined }],
    ["an unknown property", { welcomeMessage: "Hi" }],
  ])("rejects %s", async (_, override) => {
    const business = await createBusiness(testDb.db);

    const response = await send("POST", "/workflows", { ...buildWorkflowBody({ businessId: business.id }), ...override });

    expect(response.status).toBe(400);
  });

  it("answers 404 for a business that does not exist", async () => {
    const response = await send("POST", "/workflows", buildWorkflowBody({ businessId: crypto.randomUUID() }));

    expect(response.status).toBe(404);
  });

  it("answers 409 for a slug that the business already has", async () => {
    const { businessId, slug } = await createWorkflow(testDb.db);

    const response = await send("POST", "/workflows", buildWorkflowBody({ businessId, slug }));

    expect(response.status).toBe(409);
  });
});

describe("PUT /workflows/:id", () => {
  it("replaces the workflow", async () => {
    const { id, businessId } = await createWorkflow(testDb.db);
    const { businessId: _, ...body } = buildWorkflowBody({ businessId, title: "New title" });

    const response = await send("PUT", `/workflows/${id}`, body);

    expect(response.status).toBe(200);
    expect((await workflowsOf(testDb.db, businessId))[0]).toMatchObject(body);
  });

  it.each([crypto.randomUUID(), "not-a-uuid"])("answers 404 for the workflow %s", async (id) => {
    const { businessId: _, ...body } = buildWorkflowBody({ businessId: crypto.randomUUID() });

    expect((await send("PUT", `/workflows/${id}`, body)).status).toBe(404);
  });

  it("answers 409 for the slug of another workflow", async () => {
    const first = await createWorkflow(testDb.db);
    const second = await createWorkflow(testDb.db, { businessId: first.businessId });
    const { businessId: _, ...body } = buildWorkflowBody({ businessId: first.businessId, slug: first.slug });

    expect((await send("PUT", `/workflows/${second.id}`, body)).status).toBe(409);
  });
});
