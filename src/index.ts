import { Elysia } from "elysia";
import { db } from "../db/instance";
import { env } from "../lib/env";
import { saveInboundEvent } from "../services/inbound-message.service";
import { DatafyProvider } from "./whatsapp/datafy.provider";
import { InvalidWebhookError } from "./whatsapp/provider";

const provider = new DatafyProvider({
  baseUrl: env.DATAFY_BASE_URL,
  webhookSecret: env.WHATSAPP_WEBHOOK_SECRET,
});

export const app = new Elysia().post(
  "/whatsapp/webhook",
  async ({ body, status, headers }) => {
    const rawBody = body as string;

    if (!provider.verifySignature({ rawBody, headers })) {
      return status(401, { error: "Invalid webhook signature" });
    }

    let events;
    try {
      events = provider.parseWebhook(rawBody);
    } catch (error) {
      if (!(error instanceof InvalidWebhookError)) throw error;
      return status(400, { error: "Invalid webhook body" });
    }

    let saved = 0;
    for (const event of events) {
      const result = await saveInboundEvent(db, event);
      if (result === "saved") saved++;
      if (result === "unknown_channel") {
        console.error(`No channel for phone number id ${event.channelExternalId}`);
      }
    }

    return { received: saved };
  },
  { parse: "text" },
);

if (import.meta.main) {
  app.listen(env.PORT);
  console.log(`🦊 Elysia is running at ${app.server?.hostname}:${app.server?.port}`);
}
