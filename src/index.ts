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

      logger.info({ body: rawBody }, "Webhook received");

      const signatureFailure = provider.signatureFailure({ rawBody, headers });
      if (signatureFailure) {
        logger.warn({ reason: signatureFailure }, "Webhook signature rejected");
        return status(401, { error: "Invalid webhook signature" });
      }

      let events;
      let statuses;
      try {
        events = provider.parseWebhook(rawBody);
        statuses = provider.parseStatuses(rawBody);
      } catch (error) {
        if (!(error instanceof InvalidWebhookError)) throw error;
        logger.warn({ reason: error.reason }, "Webhook body rejected");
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
  logCrashes(logger);
  const telemetry = startTelemetry({ serviceName: "api" });

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, async () => {
      await telemetry.shutdown();
      process.exit(0);
    });
  }

  app.listen(env.PORT);

  if (env.ALLOWED_PHONES.length > 0) {
    logger.info(
      { allowedPhones: env.ALLOWED_PHONES },
      `Accepts only ${env.ALLOWED_PHONES.length} allowed phone(s)`,
    );
  }

  logger.info(
    `🦊 Elysia is running at ${app.server?.hostname}:${app.server?.port}`,
  );
}
