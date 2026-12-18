export const SendErrorKind = {
  RateLimited: "RATE_LIMITED",
  Transient: "TRANSIENT",
  OutcomeUnknown: "OUTCOME_UNKNOWN",
  WindowClosed: "WINDOW_CLOSED",
  RecipientUnreachable: "RECIPIENT_UNREACHABLE",
  DeliveryThrottled: "DELIVERY_THROTTLED",
  ChannelBlocked: "CHANNEL_BLOCKED",
  InvalidRequest: "INVALID_REQUEST",
  Unknown: "UNKNOWN",
} as const;

export type SendErrorKind = (typeof SendErrorKind)[keyof typeof SendErrorKind];
export type SendErrorAction = "retry" | "fail" | "hold" | "reconcile";

export type SendErrorInput = {
  httpStatus?: number;
  metaCode?: number;
  networkCode?: string;
  retryAfterSeconds?: number;
};

export type SendErrorClassification = {
  kind: SendErrorKind;
  action: SendErrorAction;
  retryAfterMs?: number;
};

const ACTIONS: Record<SendErrorKind, SendErrorAction> = {
  RATE_LIMITED: "retry",
  TRANSIENT: "retry",
  OUTCOME_UNKNOWN: "reconcile",
  WINDOW_CLOSED: "fail",
  RECIPIENT_UNREACHABLE: "fail",
  DELIVERY_THROTTLED: "fail",
  CHANNEL_BLOCKED: "hold",
  INVALID_REQUEST: "fail",
  UNKNOWN: "retry",
};

const META_CODES: Record<number, SendErrorKind> = {
  1: SendErrorKind.Transient,
  2: SendErrorKind.Transient,
  131016: SendErrorKind.Transient,
  130429: SendErrorKind.RateLimited,
  131047: SendErrorKind.WindowClosed,
  131026: SendErrorKind.RecipientUnreachable,
  131021: SendErrorKind.RecipientUnreachable,
  131030: SendErrorKind.RecipientUnreachable,
  131049: SendErrorKind.DeliveryThrottled,
  0: SendErrorKind.ChannelBlocked,
  131005: SendErrorKind.ChannelBlocked,
  131042: SendErrorKind.ChannelBlocked,
  368: SendErrorKind.ChannelBlocked,
  131031: SendErrorKind.ChannelBlocked,
  130497: SendErrorKind.ChannelBlocked,
  100: SendErrorKind.InvalidRequest,
  131008: SendErrorKind.InvalidRequest,
  131009: SendErrorKind.InvalidRequest,
};

const CHANNEL_BLOCKED_STATUSES = new Set([401, 402, 403, 409]);

// Datafy is a proxy: these statuses can come back after Meta accepted the message.
const AMBIGUOUS_STATUSES = new Set([500, 502, 504]);
// Meta gives these codes for a generic server fault, so they do not say if the message was accepted.
const GENERIC_META_CODES = new Set([1, 2]);

function kindOf({ httpStatus, metaCode, networkCode }: SendErrorInput): SendErrorKind {
  const metaKind = metaCode === undefined ? undefined : META_CODES[metaCode];
  const provesNotSent = metaKind !== undefined && !GENERIC_META_CODES.has(metaCode!);
  if (httpStatus !== undefined && AMBIGUOUS_STATUSES.has(httpStatus) && !provesNotSent) {
    return SendErrorKind.OutcomeUnknown;
  }
  if (metaKind) return metaKind;
  if (networkCode) return SendErrorKind.Transient;
  if (httpStatus === undefined) return SendErrorKind.Unknown;
  if (httpStatus === 429) return SendErrorKind.RateLimited;
  if (CHANNEL_BLOCKED_STATUSES.has(httpStatus)) return SendErrorKind.ChannelBlocked;
  if (httpStatus >= 500) return SendErrorKind.Transient;
  if (httpStatus === 400) return SendErrorKind.InvalidRequest;
  return SendErrorKind.Unknown;
}

export function classifySendError(input: SendErrorInput): SendErrorClassification {
  const kind = kindOf(input);
  const retryAfterMs = input.retryAfterSeconds === undefined ? undefined : input.retryAfterSeconds * 1000;
  return { kind, action: ACTIONS[kind], ...(retryAfterMs === undefined ? {} : { retryAfterMs }) };
}

export class SendFailedError extends Error {
  constructor(
    readonly classification: SendErrorClassification,
    readonly code: string,
    detail: string,
  ) {
    super(`Send failed (${classification.kind}, ${code}): ${detail}`);
  }
}
