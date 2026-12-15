export type WhatsappSender = "customer" | "team";

export type WhatsappEvent = {
  sender: WhatsappSender;
  channelExternalId: string;
  externalId: string;
  customerId: string;
  fromPhone: string | null;
  toPhone: string | null;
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
  headers: Record<string, string | undefined>;
};

export interface WhatsappProvider {
  verifySignature(props: VerifySignatureProps): boolean;
  parseWebhook(rawBody: string): WhatsappEvent[];
  sendText(props: SendTextProps): Promise<{ externalId: string }>;
}

export class InvalidWebhookError extends Error {
  constructor() {
    super("Invalid webhook body");
  }
}

export class SendOutcomeUnknownError extends Error {
  constructor(detail = "no answer from the provider") {
    super(`Send outcome unknown: ${detail}`);
  }
}
