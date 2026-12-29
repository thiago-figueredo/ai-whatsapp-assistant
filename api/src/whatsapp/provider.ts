import type { SignatureFailure } from "../../utils/signature.utils";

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

export type WhatsappStatusEvent = {
  channelExternalId: string;
  externalId: string;
  status: "sent" | "delivered" | "read" | "failed";
  errorCode: string | null;
};

export type SendTextProps = {
  phoneNumberId: string;
  token: string;
  to: string;
  body: string;
  options?: string[];
};

export type VerifySignatureProps = {
  rawBody: string;
  headers: Record<string, string | undefined>;
};

export interface WhatsappProvider {
  signatureFailure(props: VerifySignatureProps): SignatureFailure | undefined;
  parseWebhook(rawBody: string): WhatsappEvent[];
  parseStatuses(rawBody: string): WhatsappStatusEvent[];
  sendText(props: SendTextProps): Promise<{ externalId: string; httpStatus?: number }>;
}

export class InvalidWebhookError extends Error {
  constructor(readonly reason: string) {
    super("Invalid webhook body");
  }
}

export class SendOutcomeUnknownError extends Error {
  constructor(detail = "no answer from the provider") {
    super(`Send outcome unknown: ${detail}`);
  }
}
