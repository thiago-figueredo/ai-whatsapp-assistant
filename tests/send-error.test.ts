import { describe, expect, it } from "vitest";
import { classifySendError, SendErrorKind } from "../src/whatsapp/send-error";

describe("classifySendError", () => {
  it.each([
    [{ httpStatus: 429 }, SendErrorKind.RateLimited, "retry"],
    [{ httpStatus: 400, metaCode: 130429 }, SendErrorKind.RateLimited, "retry"],
    [{ httpStatus: 500, metaCode: 131016 }, SendErrorKind.Transient, "retry"],
    [{ metaCode: 1 }, SendErrorKind.Transient, "retry"],
    [{ metaCode: 2 }, SendErrorKind.Transient, "retry"],
    [{ httpStatus: 500 }, SendErrorKind.OutcomeUnknown, "reconcile"],
    [{ httpStatus: 502 }, SendErrorKind.OutcomeUnknown, "reconcile"],
    [{ httpStatus: 504 }, SendErrorKind.OutcomeUnknown, "reconcile"],
    [{ httpStatus: 500, metaCode: 1 }, SendErrorKind.OutcomeUnknown, "reconcile"],
    [{ httpStatus: 502, metaCode: 2 }, SendErrorKind.OutcomeUnknown, "reconcile"],
    [{ httpStatus: 500, metaCode: 999999 }, SendErrorKind.OutcomeUnknown, "reconcile"],
    [{ httpStatus: 500, metaCode: 130429 }, SendErrorKind.RateLimited, "retry"],
    [{ httpStatus: 500, metaCode: 131047 }, SendErrorKind.WindowClosed, "fail"],
    [{ httpStatus: 503 }, SendErrorKind.Transient, "retry"],
    [{ metaCode: 131047 }, SendErrorKind.WindowClosed, "fail"],
    [{ metaCode: 131026 }, SendErrorKind.RecipientUnreachable, "fail"],
    [{ metaCode: 131021 }, SendErrorKind.RecipientUnreachable, "fail"],
    [{ metaCode: 131030 }, SendErrorKind.RecipientUnreachable, "fail"],
    [{ metaCode: 131049 }, SendErrorKind.DeliveryThrottled, "fail"],
    [{ httpStatus: 401 }, SendErrorKind.ChannelBlocked, "hold"],
    [{ httpStatus: 402 }, SendErrorKind.ChannelBlocked, "hold"],
    [{ httpStatus: 403 }, SendErrorKind.ChannelBlocked, "hold"],
    [{ httpStatus: 409 }, SendErrorKind.ChannelBlocked, "hold"],
    [{ metaCode: 0 }, SendErrorKind.ChannelBlocked, "hold"],
    [{ metaCode: 131005 }, SendErrorKind.ChannelBlocked, "hold"],
    [{ metaCode: 131042 }, SendErrorKind.ChannelBlocked, "hold"],
    [{ metaCode: 368 }, SendErrorKind.ChannelBlocked, "hold"],
    [{ metaCode: 131031 }, SendErrorKind.ChannelBlocked, "hold"],
    [{ metaCode: 130497 }, SendErrorKind.ChannelBlocked, "hold"],
    [{ httpStatus: 400, metaCode: 100 }, SendErrorKind.InvalidRequest, "fail"],
    [{ metaCode: 131008 }, SendErrorKind.InvalidRequest, "fail"],
    [{ metaCode: 131009 }, SendErrorKind.InvalidRequest, "fail"],
    [{ httpStatus: 400 }, SendErrorKind.InvalidRequest, "fail"],
    [{ httpStatus: 418 }, SendErrorKind.Unknown, "retry"],
    [{ metaCode: 999999 }, SendErrorKind.Unknown, "retry"],
    [{ networkCode: "ECONNREFUSED" }, SendErrorKind.Transient, "retry"],
  ])("maps %j to %s with action %s", (input, kind, action) => {
    expect(classifySendError(input)).toMatchObject({ kind, action });
  });

  it("prefers the Meta code over the HTTP status", () => {
    expect(classifySendError({ httpStatus: 400, metaCode: 131047 }).kind).toBe(SendErrorKind.WindowClosed);
  });

  it("reads the wait time of a rate limit in milliseconds", () => {
    expect(classifySendError({ httpStatus: 429, retryAfterSeconds: 12 }).retryAfterMs).toBe(12_000);
  });
});
