import axios from "axios";
import { z } from "zod";
import { logger } from "../../lib/logger";
import { buildMenuMessage } from "../../utils/whatsapp-menu.utils";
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
  interactive: z
    .object({
      button_reply: z.object({ title: z.string() }).optional(),
      list_reply: z.object({ title: z.string() }).optional(),
    })
    .optional(),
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

const dropped = (reason: string, fields: Record<string, unknown> = {}) =>
  logger.warn({ event: "webhook.item_dropped", reason, ...fields }, "Webhook item dropped");

function textOf({ type, text, interactive }: Message) {
  if (type === "text" && text) return text.body;
  const tapped = interactive?.button_reply ?? interactive?.list_reply;
  return type === "interactive" && tapped ? tapped.title : null;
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
        if (!metadata) {
          const items = messages.length + message_echoes.length;
          if (items > 0) dropped("the change has no metadata", { items });
          return [];
        }
        const businessPhone = metadata.display_phone_number ?? null;
        const channelExternalId = metadata.phone_number_id;

        const fromCustomer = messages.flatMap((message) => {
          const customerId = message.from_user_id ?? message.from;
          if (!customerId) {
            dropped("the message has no customer id", { waMessageId: message.id });
            return [];
          }

          const body = textOf(message);
          if (body === null) {
            dropped(`the message type ${message.type} is not text`, { waMessageId: message.id });
            return [];
          }

          return [
            {
              sender: "customer" as const,
              channelExternalId,
              externalId: message.id,
              customerId,
              fromPhone: message.from ?? null,
              toPhone: businessPhone,
              body,
            },
          ];
        });

        const fromTeam = message_echoes.flatMap((message) => {
          const customerId = message.to_user_id ?? message.to;
          if (!customerId) {
            dropped("the echo has no customer id", { waMessageId: message.id });
            return [];
          }

          const body = textOf(message);
          if (body === null) {
            dropped(`the echo type ${message.type} is not text`, { waMessageId: message.id });
            return [];
          }

          return [
            {
              sender: "team" as const,
              channelExternalId,
              externalId: message.id,
              customerId,
              fromPhone: message.from ?? businessPhone,
              toPhone: message.to ?? null,
              body,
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
        if (!metadata) {
          if (statuses.length > 0) dropped("the change has no metadata", { statuses: statuses.length });
          return [];
        }
        return statuses
          .flatMap((entry) => {
            const parsed = STATUS.safeParse(entry);
            if (parsed.success && DELIVERY_STATUSES.has(parsed.data.status)) return [parsed.data];
            dropped(
              parsed.success ? `status ${parsed.data.status} is not a delivery status` : "the status is not readable",
              parsed.success ? { waMessageId: parsed.data.id } : {},
            );
            return [];
          })
          .map(({ id, status, errors }) => ({
            channelExternalId: metadata.phone_number_id,
            externalId: id,
            status: status as WhatsappStatusEvent["status"],
            errorCode: errors?.[0] ? String(errors[0].code) : null,
          }));
      });
  }

  async sendText({ phoneNumberId, token, to, body, options }: SendTextProps): Promise<{ externalId: string; httpStatus?: number }> {
    const message = buildMenuMessage(body, options);
    logger.info(
      {
        event: "reply.send.message_kind",
        messageKind: message.kind,
        optionCount: options?.length ?? 0,
        reason: message.reason,
      },
      `Send a ${message.kind} message because ${message.reason}`,
    );
    if (message.length > MAX_TEXT_LENGTH) {
      throw new SendFailedError(classifySendError({ httpStatus: 400 }), "text_too_long", `${message.length} characters`);
    }
    try {
      const { data, status: httpStatus } = await this.http.post(
        `/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to,
          ...message.content,
        },
        { headers: { Authorization: `Bearer ${token}` } },
      );

      const response = SEND_RESPONSE.safeParse(data);
      if (!response.success) throw new SendOutcomeUnknownError("Datafy response has no message id");

      return { externalId: response.data.messages[0].id, httpStatus };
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
