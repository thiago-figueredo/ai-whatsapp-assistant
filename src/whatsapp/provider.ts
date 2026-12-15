export type WhatsappSender = "customer" | "team";

export type WhatsappEvent = {
  sender: WhatsappSender;
  /** The id of the business number at the provider (`phone_number_id`). It finds the channel. */
  channelExternalId: string;
  /** The `wamid` of the message. It makes the save idempotent. */
  externalId: string;
  /** The provider user id of the customer (BSUID), or the phone when the provider sends no id. */
  customerId: string;
  fromPhone: string | null;
  toPhone: string | null;
  /** The text, or a marker like `[image]` for a message that is not text. */
  body: string;
};

export type SendTextProps = {
  phoneNumberId: string;
  token: string;
  to: string;
  body: string;
};

export type VerifySignatureProps = {
  rawBody: string;
  /** Header names in lower case. */
  headers: Record<string, string | undefined>;
};

export interface WhatsappProvider {
  verifySignature(props: VerifySignatureProps): boolean;
  /** Throws `InvalidWebhookError` when the body is not a webhook. Events that carry no message give an empty list. */
  parseWebhook(rawBody: string): WhatsappEvent[];
  sendText(props: SendTextProps): Promise<{ externalId: string }>;
}

export class InvalidWebhookError extends Error {
  constructor() {
    super("Invalid webhook body");
  }
}
