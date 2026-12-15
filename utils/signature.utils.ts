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
export function isValidDatafySignature({
  rawBody,
  timestamp,
  signature,
  secret,
}: DatafySignatureProps) {
  if (!timestamp || !signature) return false;

  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  // A timestamp that is not a number gives NaN, and this check rejects it.
  if (!(age <= MAX_AGE_SECONDS)) return false;

  const expected = Buffer.from(
    "sha256=" +
      createHmac("sha256", secret)
        .update(`${timestamp}.${rawBody}`)
        .digest("hex"),
  );
  const received = Buffer.from(signature);

  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
}
