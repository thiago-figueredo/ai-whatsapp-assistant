import { Elysia } from "elysia";
import { env } from "../lib/env";
import { DATAFY_WHATSAPP_WEBHOOK_SCHEMA } from "../schemas/datafy-whatsapp-webhook.schema";
import { MessageService } from "../services/message-service";
import { parseJson } from "../utils/json.utils";
import { isValidDatafySignature } from "../utils/signature.utils";

export const app = new Elysia().post(
  "/whatsapp/webhook",
  ({ body, status, headers }) => {
    const rawBody = body as string;

    const isFromDatafy = isValidDatafySignature({
      rawBody,
      timestamp: headers["x-datafy-timestamp"],
      signature: headers["x-datafy-signature-256"],
      secret: env.WHATSAPP_WEBHOOK_SECRET,
    });
    if (!isFromDatafy) {
      return status(401, { error: "Invalid webhook signature" });
    }

    const webhook = DATAFY_WHATSAPP_WEBHOOK_SCHEMA.safeParse(parseJson(rawBody));
    if (!webhook.success) {
      console.error("Invalid webhook body", webhook.error.issues);
      return status(400, { error: "Invalid webhook body" });
    }

    const messages = MessageService.getTextMessages(webhook.data);

    // Do not wait for the reply. Datafy counts a slow response as a failure.
    for (const message of messages) {
      MessageService.reply(message).catch((error) =>
        console.error(`Failed to reply to ${message.id}`, error),
      );
    }

    return { received: messages.length };
  },
  // The signature needs the body exactly as it arrived.
  { parse: "text" },
);

if (import.meta.main) {
  app.listen(env.PORT);
  console.log(
    `🦊 Elysia is running at ${app.server?.hostname}:${app.server?.port}`,
  );
}
