import { createHash, timingSafeEqual } from "node:crypto";

const digest = (value: string) => createHash("sha256").update(value).digest();

export function adminKeyFailure(provided: string | undefined, expected: string | undefined) {
  if (!expected) return "ADMIN_API_KEY is not set";
  if (!provided) return "the request has no x-admin-key header";
  return timingSafeEqual(digest(provided), digest(expected)) ? undefined : "the admin key is wrong";
}
