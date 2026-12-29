import { Elysia } from "elysia";
import { db } from "../db/instance";
import { env } from "../lib/env";
import { logger } from "../lib/logger";
import { startTelemetry } from "../lib/telemetry-sdk";
import { UnitOfWork } from "../db/repositories/unit-of-work";
import { InboundMessageService } from "../services/inbound-message.service";
import { MessageStatusService } from "../services/message-status.service";
import { WebhookService } from "../services/webhook.service";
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
