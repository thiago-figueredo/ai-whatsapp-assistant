import { Elysia } from "elysia";
import { db } from "../db/instance";
import { env } from "../lib/env";
import { TransactionRunner } from "../db/repositories/transaction-runner";
import { InboundMessageService } from "../services/inbound-message.service";
import { MessageStatusService } from "../services/message-status.service";
import { WebhookService } from "../services/webhook.service";
import { DatafyProvider } from "./whatsapp/datafy.provider";
import { InvalidWebhookError } from "./whatsapp/provider";

const provider = new DatafyProvider({
  baseUrl: env.DATAFY_BASE_URL,
  webhookSecret: env.WHATSAPP_WEBHOOK_SECRET,
});

const transactions = new TransactionRunner(db);
const webhooks = new WebhookService(new InboundMessageService(transactions), new MessageStatusService(transactions));

export const app = new Elysia().post(
  "/whatsapp/webhook",
  async ({ body, status, headers }) => {
    const rawBody = body as string;

    if (!provider.verifySignature({ rawBody, headers })) {
      return status(401, { error: "Invalid webhook signature" });
    }

    let events;
    let statuses;
    try {
      events = provider.parseWebhook(rawBody);
      statuses = provider.parseStatuses(rawBody);
    } catch (error) {
      if (!(error instanceof InvalidWebhookError)) throw error;
      return status(400, { error: "Invalid webhook body" });
    }

    const received = await webhooks.process({ events, statuses });

    return { received };
  },
  { parse: "text" },
);

if (import.meta.main) {
  app.listen(env.PORT);
  console.log(`🦊 Elysia is running at ${app.server?.hostname}:${app.server?.port}`);
}
