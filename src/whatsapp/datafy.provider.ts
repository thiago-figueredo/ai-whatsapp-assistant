import axios from "axios";
import { z } from "zod";
import { parseJson } from "../../utils/json.utils";
import { datafySignatureFailure } from "../../utils/signature.utils";
import {
  InvalidWebhookError,
  SendOutcomeUnknownError,
  type SendTextProps,
  type VerifySignatureProps,
  type WhatsappEvent,
  type WhatsappStatusEvent,
  type WhatsappProvider,
} from "./provider";
import { classifySendError, SendFailedError } from "./send-error";

const MESSAGE = z.object({
  id: z.string(),
  type: z.string(),
  from: z.string().optional(),
  from_user_id: z.string().optional(),
  to: z.string().optional(),
  to_user_id: z.string().optional(),
  text: z.object({ body: z.string() }).optional(),
});

const STATUS = z.object({
  id: z.string(),
  status: z.string(),
  errors: z.array(z.object({ code: z.number() })).optional(),
});

const DELIVERY_STATUSES = new Set(["sent", "delivered", "read", "failed"]);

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
            statuses: z.array(z.unknown()).optional(),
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
const MAX_TEXT_LENGTH = 4096;

const ERROR_BODY = z.object({
  statusCode: z.number().optional(),
  message: z.string().optional(),
  error: z.object({ code: z.number().optional(), message: z.string().optional() }).optional(),
});

function sendFailure(httpStatus: number, data: unknown) {
  const body = ERROR_BODY.safeParse(data);
  const metaCode = body.success ? body.data.error?.code : undefined;
  const detail = (body.success && (body.data.error?.message ?? body.data.message)) || "no detail";
  const seconds = httpStatus === 429 ? /(\d+)s\b/.exec(detail)?.[1] : undefined;
  const classification = classifySendError({
    httpStatus,
    metaCode,
    retryAfterSeconds: seconds === undefined ? undefined : Number(seconds),
  });
  return new SendFailedError(classification, String(metaCode ?? httpStatus), detail);
}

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

  signatureFailure({ rawBody, headers }: VerifySignatureProps) {
    return datafySignatureFailure({
      rawBody,
      timestamp: headers["x-datafy-timestamp"],
      signature: headers["x-datafy-signature-256"],
      secret: this.config.webhookSecret,
    });
  }

  parseWebhook(rawBody: string): WhatsappEvent[] {
    const webhook = WEBHOOK.safeParse(parseJson(rawBody));
    if (!webhook.success) throw new InvalidWebhookError(z.prettifyError(webhook.error));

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

  parseStatuses(rawBody: string): WhatsappStatusEvent[] {
    const webhook = WEBHOOK.safeParse(parseJson(rawBody));
    if (!webhook.success) throw new InvalidWebhookError(z.prettifyError(webhook.error));

    return webhook.data.entry
      .flatMap(({ changes }) => changes)
      .flatMap(({ value: { metadata, statuses = [] } }) => {
        if (!metadata) return [];
        return statuses
          .flatMap((entry) => {
            const parsed = STATUS.safeParse(entry);
            return parsed.success && DELIVERY_STATUSES.has(parsed.data.status) ? [parsed.data] : [];
          })
          .map(({ id, status, errors }) => ({
            channelExternalId: metadata.phone_number_id,
            externalId: id,
            status: status as WhatsappStatusEvent["status"],
            errorCode: errors?.[0] ? String(errors[0].code) : null,
          }));
      });
  }

  async sendText({ phoneNumberId, token, to, body }: SendTextProps) {
    if (body.length > MAX_TEXT_LENGTH) {
      throw new SendFailedError(classifySendError({ httpStatus: 400 }), "text_too_long", `${body.length} characters`);
    }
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
      if (error.response) throw sendFailure(error.response.status, error.response.data);
      if (error.code && NOT_SENT_CODES.has(error.code)) {
        throw new SendFailedError(classifySendError({ networkCode: error.code }), error.code, "not sent");
      }
      throw new SendOutcomeUnknownError(error.code ?? error.message);
    }
  }
}
