import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { BusinessConfigRepository } from "../db/repositories/business-config.repository";
import { BusinessConfigService } from "../services/business-config.service";
import { createTestDb } from "./db.utils";
import { createBusiness, createChannel, createWorkflow } from "./factories";
import { logger } from "../lib/logger";

let testDb: Awaited<ReturnType<typeof createTestDb>>;
let service: BusinessConfigService;

beforeAll(async () => {
  testDb = await createTestDb();
  service = new BusinessConfigService(new BusinessConfigRepository(testDb.db));
});

afterAll(() => testDb.close());
afterEach(() => vi.restoreAllMocks());

describe("BusinessConfigService.loadForChannel", () => {
  it("returns the business and its workflows", async () => {
    const business = await createBusiness(testDb.db, { name: "Acme", services: ["Cut", "Dye"], welcomeMessage: "Hello!" });
    const channel = await createChannel(testDb.db, { businessId: business.id });
    const workflow = await createWorkflow(testDb.db, {
      businessId: business.id,
      slug: "booking",
      intakeFields: [{ key: "date", label: "Date", type: "text", example: "monday" }],
      title: "Book a visit",
    });

    const result = await service.loadForChannel(channel.id);

    expect(result).toEqual({
      ok: true,
      value: {
        business: {
          name: "Acme",
          summary: business.summary,
          services: ["Cut", "Dye"],
          aiAssistant: business.aiAssistant,
          welcomeMessage: "Hello!",
        },
        workflows: [
          {
            slug: "booking",
            whenToUse: "When the customer wants to buy.",
            intakeFields: [{ key: "date", label: "Date", type: "text", example: "monday" }],
            completionMessage: "Thanks. We will contact you.",
            title: "Book a visit",
          },
        ],
        workflowIds: { booking: workflow.id },
      },
    });
  });

  it("returns an empty workflow list for a business with no workflow", async () => {
    const channel = await createChannel(testDb.db);

    const result = await service.loadForChannel(channel.id);

    expect(result.ok && result.value.workflows).toEqual([]);
  });

  it("does not return workflows of another business", async () => {
    const channel = await createChannel(testDb.db);
    await createWorkflow(testDb.db);

    const result = await service.loadForChannel(channel.id);

    expect(result.ok && result.value.workflows).toEqual([]);
  });

  it("orders workflows by slug", async () => {
    const business = await createBusiness(testDb.db);
    const channel = await createChannel(testDb.db, { businessId: business.id });
    await createWorkflow(testDb.db, { businessId: business.id, slug: "b" });
    await createWorkflow(testDb.db, { businessId: business.id, slug: "a" });

    const result = await service.loadForChannel(channel.id);

    expect(result.ok && result.value.workflows.map((w) => w.slug)).toEqual(["a", "b"]);
  });

  it("logs and fails when the business config is invalid", async () => {
    const error = vi.spyOn(logger, "error").mockImplementation(() => {});
    const business = await createBusiness(testDb.db, { summary: "" });
    const channel = await createChannel(testDb.db, { businessId: business.id });

    expect(await service.loadForChannel(channel.id)).toEqual({ ok: false });
    expect(error).toHaveBeenCalled();
  });

  it("logs and fails when a workflow is invalid", async () => {
    const error = vi.spyOn(logger, "error").mockImplementation(() => {});
    const business = await createBusiness(testDb.db);
    const channel = await createChannel(testDb.db, { businessId: business.id });
    await createWorkflow(testDb.db, { businessId: business.id, whenToUse: "" });

    expect(await service.loadForChannel(channel.id)).toEqual({ ok: false });
    expect(error).toHaveBeenCalled();
  });

  it("fails when the channel does not exist", async () => {
    const error = vi.spyOn(logger, "error").mockImplementation(() => {});

    const result = await service.loadForChannel("00000000-0000-0000-0000-000000000000");

    expect(result).toEqual({ ok: false });
    expect(error).toHaveBeenCalled();
  });
});
