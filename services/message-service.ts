import { google } from "@ai-sdk/google";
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

    await WhatsappService.sendText({
      phoneNumberId,
      to: from,
      body: intent.resposta,
    });

    console.log(
      `Replied to ${id}: intent=${intent.intencao_principal} chamar_equipe=${intent.chamar_equipe}`,
    );
  }
}
