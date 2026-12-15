import axios from "axios";
import { z } from "zod";
import { parseJson } from "../../utils/json.utils";
import { isValidDatafySignature } from "../../utils/signature.utils";
import {
  InvalidWebhookError,
  SendOutcomeUnknownError,
  type SendTextProps,
  type VerifySignatureProps,
  type WhatsappEvent,
  type WhatsappProvider,
} from "./provider";

const MESSAGE = z.object({
  id: z.string(),
  type: z.string(),
  from: z.string().optional(),
  from_user_id: z.string().optional(),
  to: z.string().optional(),
  to_user_id: z.string().optional(),
  text: z.object({ body: z.string() }).optional(),
});

const WEBHOOK = z.object({
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          value: z.object({
            metadata: z
              .object({
                phone_number_id: z.string(),
                display_phone_number: z.string().optional(),
              })
              .optional(),
            messages: z.array(MESSAGE).optional(),
            message_echoes: z.array(MESSAGE).optional(),
          }),
        }),
      ),
    }),
  ),
});

const SEND_RESPONSE = z.object({
  messages: z.array(z.object({ id: z.string() })).min(1),
});

const NOT_SENT_CODES = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"]);

type Message = z.infer<typeof MESSAGE>;

function bodyOf({ type, text }: Message) {
  return type === "text" && text ? text.body : `[${type}]`;
}

export class DatafyProvider implements WhatsappProvider {
  private readonly http;

  constructor(
    private readonly config: { baseUrl: string; webhookSecret: string },
  ) {
    this.http = axios.create({ baseURL: config.baseUrl, timeout: 30_000 });
  }

  verifySignature({ rawBody, headers }: VerifySignatureProps) {
    return isValidDatafySignature({
      rawBody,
      timestamp: headers["x-datafy-timestamp"],
      signature: headers["x-datafy-signature-256"],
      secret: this.config.webhookSecret,
    });
  }

  parseWebhook(rawBody: string): WhatsappEvent[] {
    const webhook = WEBHOOK.safeParse(parseJson(rawBody));
    if (!webhook.success) throw new InvalidWebhookError();

    return webhook.data.entry
      .flatMap(({ changes }) => changes)
      .flatMap(({ value: { metadata, messages = [], message_echoes = [] } }) => {
        if (!metadata) return [];
        const businessPhone = metadata.display_phone_number ?? null;
        const channelExternalId = metadata.phone_number_id;

        const fromCustomer = messages.flatMap((message) => {
          const customerId = message.from_user_id ?? message.from;
          if (!customerId) return [];

          return [
            {
              sender: "customer" as const,
              channelExternalId,
              externalId: message.id,
              customerId,
              fromPhone: message.from ?? null,
              toPhone: businessPhone,
              body: bodyOf(message),
            },
          ];
        });

        const fromTeam = message_echoes.flatMap((message) => {
          const customerId = message.to_user_id ?? message.to;
          if (!customerId) return [];

          return [
            {
              sender: "team" as const,
              channelExternalId,
              externalId: message.id,
              customerId,
              fromPhone: message.from ?? businessPhone,
              toPhone: message.to ?? null,
              body: bodyOf(message),
            },
          ];
        });

        return [...fromCustomer, ...fromTeam];
      });
  }

  async sendText({ phoneNumberId, token, to, body }: SendTextProps) {
    try {
      const { data } = await this.http.post(
        `/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to,
          type: "text",
          text: { body, preview_url: false },
        },
        { headers: { Authorization: `Bearer ${token}` } },
      );

      const response = SEND_RESPONSE.safeParse(data);
      if (!response.success) throw new SendOutcomeUnknownError("Datafy response has no message id");

      return { externalId: response.data.messages[0].id };
    } catch (error) {
      if (!axios.isAxiosError(error)) throw error;
      if (error.response) {
        throw new Error(`Datafy send failed: ${error.response.status} ${JSON.stringify(error.response.data)}`);
      }
      if (error.code && NOT_SENT_CODES.has(error.code)) throw new Error(`Datafy send failed: ${error.code}`);
      throw new SendOutcomeUnknownError(error.code ?? error.message);
    }
  }
}
