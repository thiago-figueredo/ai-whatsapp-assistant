import { google } from "@ai-sdk/google";
import { findChannel } from "../db/channels";
import { db } from "../db/instance";
import { env } from "../lib/env";
import type { DatafyWhatsappWebhook } from "../schemas/datafy-whatsapp-webhook.schema";
import { IntentSchema } from "../schemas/intent-schema";
import { AIService } from "./ai-service";
import { WhatsappService } from "./whatsapp-service";

const MAIN_MODEL = "gemini-3-flash-preview";
const FALLBACK_MODEL = "gemini-3.5-flash-lite";

type IncomingText = {
  phoneNumberId: string;
  from: string;
  id: string;
  body: string;
};

export class MessageService {
  // One webhook call can carry more than one entry, change and message.
  static getTextMessages({ entry }: DatafyWhatsappWebhook): IncomingText[] {
    return entry
      .flatMap(({ changes }) => changes)
      .flatMap(({ value: { metadata, messages = [] } }) =>
        messages.flatMap(({ from, id, text }) =>
          metadata && text?.body
            ? [
                {
                  phoneNumberId: metadata.phone_number_id,
                  from,
                  id,
                  body: text.body,
                },
              ]
            : [],
        ),
      );
  }

  static async reply({ phoneNumberId, from, id, body }: IncomingText) {
    const intent = await AIService.generateText({
      prompt: body,
      models: [google(MAIN_MODEL), google(FALLBACK_MODEL)],
      outputSchema: IntentSchema,
    });

    // Read the token late, so that it stays in memory only while the message is sent.
    const channel = await findChannel(db, env.CREDENTIALS_ENCRYPTION_KEY, {
      provider: "datafy",
      externalId: phoneNumberId,
    });
    if (!channel) throw new Error(`No channel for phone number id ${phoneNumberId}`);

    await WhatsappService.sendText({
      token: channel.providerToken,
      phoneNumberId,
      to: from,
      body: intent.resposta,
    });

    console.log(
      `Replied to ${id}: intent=${intent.intencao_principal} chamar_equipe=${intent.chamar_equipe}`,
    );
  }
}
