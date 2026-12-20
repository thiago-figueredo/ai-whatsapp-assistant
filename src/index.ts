import { Elysia } from "elysia";
import { z } from "zod";
import { db } from "../db/instance";
import { env } from "../lib/env";
import { logger } from "../lib/logger";
import { startTelemetry } from "../lib/telemetry-sdk";
import { UnitOfWork } from "../db/repositories/unit-of-work";
import { InboundMessageService } from "../services/inbound-message.service";
import { MessageStatusService } from "../services/message-status.service";
import { WebhookService } from "../services/webhook.service";
import { WorkflowService } from "../services/workflow.service";
import { WORKFLOW_CREATE_SCHEMA, WORKFLOW_UPDATE_SCHEMA } from "../schemas/workflow.schema";
import { adminKeyFailure } from "../utils/admin-key.utils";
import { logCrashes } from "../utils/crash-logger.utils";
import { requestLogger, traceRequest } from "../utils/request-logger.utils";
import { DatafyProvider } from "./whatsapp/datafy.provider";
import { InvalidWebhookError } from "./whatsapp/provider";

const provider = new DatafyProvider({
  baseUrl: env.DATAFY_BASE_URL,
  webhookSecret: env.WHATSAPP_WEBHOOK_SECRET,
});

const unitOfWork = new UnitOfWork(db);
const webhooks = new WebhookService(
  new InboundMessageService(unitOfWork, env.ALLOWED_PHONES),
  new MessageStatusService(unitOfWork),
);

const workflowService = new WorkflowService(unitOfWork);

const ERRORS = {
  business_not_found: [404, "Business not found"],
  not_found: [404, "Workflow not found"],
  slug_taken: [409, "The business already has a workflow with this slug"],
} as const;

type Headers = Record<string, string | undefined>;

function unauthorized(headers: Headers) {
  const reason = adminKeyFailure(headers["x-admin-key"], env.ADMIN_API_KEY);
  if (reason) logger.warn({ event: "admin.rejected", reason }, "Admin request rejected");
  return reason !== undefined;
}

function rejectBody(error: z.ZodError) {
  const reason = z.prettifyError(error);
  logger.warn({ event: "workflow.body_rejected", reason }, "Workflow body rejected");
  return { error: "Invalid workflow", reason };
}

export const app = new Elysia().use(requestLogger(logger)).post(
  "/whatsapp/webhook",
  ({ body, status, headers, request }) =>
    traceRequest(request, async () => {
      const rawBody = body as string;

      logger.info({ event: "webhook.received", webhookBody: rawBody }, "Webhook received");

      const signatureFailure = provider.signatureFailure({ rawBody, headers });
      if (signatureFailure) {
        logger.warn({ event: "webhook.signature_rejected", reason: signatureFailure }, "Webhook signature rejected");
        return status(401, { error: "Invalid webhook signature" });
      }

      logger.info({ event: "webhook.verified" }, "Webhook signature accepted");

      let events;
      let statuses;
      try {
        events = provider.parseWebhook(rawBody);
        statuses = provider.parseStatuses(rawBody);
      } catch (error) {
        if (!(error instanceof InvalidWebhookError)) throw error;
        logger.warn({ event: "webhook.body_rejected", reason: error.reason }, "Webhook body rejected");
        return status(400, {
          error: "Invalid webhook body",
          reason: error.reason,
        });
      }

      const received = await webhooks.process({ events, statuses });

      return { received };
    }),
  { parse: "text" },
)
  .post("/workflows", ({ body, status, headers, request }) =>
    traceRequest(request, async () => {
      if (unauthorized(headers)) return status(401, { error: "Invalid admin key" });
      const workflow = WORKFLOW_CREATE_SCHEMA.safeParse(body);
      if (!workflow.success) return status(400, rejectBody(workflow.error));

      const saved = await workflowService.create(workflow.data);
      if (saved.result === "saved") return status(201, { id: saved.id });
      const [code, error] = ERRORS[saved.result];
      return status(code, { error });
    }),
  )
  .put("/workflows/:id", ({ body, params, status, headers, request }) =>
    traceRequest(request, async () => {
      if (unauthorized(headers)) return status(401, { error: "Invalid admin key" });
      const id = z.uuid().safeParse(params.id);
      if (!id.success) return status(404, { error: "Workflow not found" });
      const changes = WORKFLOW_UPDATE_SCHEMA.safeParse(body);
      if (!changes.success) return status(400, rejectBody(changes.error));

      const saved = await workflowService.update(id.data, changes.data);
      if (saved.result === "saved") return { id: saved.id };
      const [code, error] = ERRORS[saved.result];
      return status(code, { error });
    }),
  );

if (import.meta.main) {
  const telemetry = startTelemetry({ serviceName: "api" });
  logCrashes(logger, telemetry.shutdown);

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, async () => {
      await telemetry.shutdown();
      process.exit(0);
    });
  }

  app.listen(env.PORT);

  if (env.ALLOWED_PHONES.length > 0) {
    logger.info(
      { event: "app.allowed_phones", allowedPhones: env.ALLOWED_PHONES },
      `Accepts only ${env.ALLOWED_PHONES.length} allowed phone(s)`,
    );
  }

  logger.info(
    { event: "app.started" },
    `🦊 Elysia is running at ${app.server?.hostname}:${app.server?.port}`,
  );
}
