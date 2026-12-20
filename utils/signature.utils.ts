import { createHmac, timingSafeEqual } from "node:crypto";

const MAX_AGE_SECONDS = 300;

type DatafySignatureProps = {
  rawBody: string;
  timestamp: string | undefined;
  signature: string | undefined;
  secret: string;
};

// Datafy signs "<timestamp>.<raw body>" with HMAC-SHA256.
// https://developers.datafyapi.com.br/api-reference/whatsapp/webhooks/validar-assinatura
export type SignatureFailure =
  | "missing_signature"
  | "missing_timestamp"
  | "expired_timestamp"
  | "signature_mismatch";

export function datafySignatureFailure({
  rawBody,
  timestamp,
  signature,
  secret,
}: DatafySignatureProps): SignatureFailure | undefined {
  if (!signature) return "missing_signature";
  if (!timestamp) return "missing_timestamp";

  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  // A timestamp that is not a number gives NaN, and this check rejects it.
  if (!(age <= MAX_AGE_SECONDS)) return "expired_timestamp";

  const expected = Buffer.from(
    "sha256=" +
      createHmac("sha256", secret)
        .update(`${timestamp}.${rawBody}`)
        .digest("hex"),
  );
  const received = Buffer.from(signature);

  const matches = received.length === expected.length && timingSafeEqual(received, expected);
  return matches ? undefined : "signature_mismatch";
}
