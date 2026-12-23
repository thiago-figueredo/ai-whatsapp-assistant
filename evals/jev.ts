import { z } from "zod";
import { logger } from "../lib/logger";

const URL = "https://opencode.ai/inference/systemone/v1/systemone";
const MAX_RETRIES = 2;
const TIMEOUT_MS = 30_000;
const DEFAULT_WAIT_MS = 2_000;
const MAX_WAIT_MS = 30_000;

type Deps = {
  apiKey: string;
  model: string;
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  sleep?: (ms: number) => Promise<unknown>;
  now?: () => number;
};

export type Jev = <Name extends string>(
  state: unknown,
  questions: Record<Name, string>,
) => Promise<Record<Name, number>>;

const isTransient = (status: number) => status === 429 || status >= 500;

const waitMs = (response: Response) => {
  const seconds = Number(response.headers.get("retry-after"));
  return seconds > 0 ? seconds * 1_000 : DEFAULT_WAIT_MS;
};

const findStopReason = (status: number, attempt: number, delayMs: number) => {
  if (!isTransient(status)) return "a retry cannot help";
  if (attempt > MAX_RETRIES) return "no retries left";
  if (delayMs > MAX_WAIT_MS) return `the server asks to wait ${delayMs / 1_000} s`;
};

const answersSchema = (names: string[]) =>
  z.object({
    answers: z.object(Object.fromEntries(names.map((name) => [name, z.object({ noul: z.number().min(0).max(1) })]))),
  });

export function createJev({
  apiKey,
  model,
  fetch = globalThis.fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = Date.now,
}: Deps): Jev {
  let blockedUntil = 0;

  const post = async (body: string) => {
    const blockedMs = blockedUntil - now();
    if (blockedMs > 0) {
      const reason = `the server asked to wait, ${Math.ceil(blockedMs / 1_000)} s are left`;
      logger.warn({ event: "jev.skipped", model, reason }, "Jev request skipped");
      throw new Error(`Jev was not asked: ${reason}`);
    }

    for (let attempt = 1; ; attempt++) {
      logger.info({ event: "jev.requested", model, attempt }, "Jev request started");

      const startedAt = performance.now();
      const response = await fetch(URL, {
        method: "POST",
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });

      const fields = { model, attempt, status: response.status, durationMs: Math.round(performance.now() - startedAt) };

      if (response.ok) {
        logger.info({ event: "jev.answered", ...fields }, "Jev answered");
        return response.json();
      }

      const delayMs = waitMs(response);
      const stopReason = findStopReason(response.status, attempt, delayMs);

      if (stopReason) {
        if (isTransient(response.status) && delayMs > MAX_WAIT_MS) blockedUntil = now() + delayMs;
        logger.warn({ event: "jev.failed", ...fields, delayMs, reason: stopReason }, "Jev request failed");
        throw new Error(`Jev answered with status ${response.status}: ${stopReason}`);
      }

      logger.warn({ event: "jev.retried", ...fields, delayMs }, "Jev is busy, trying again");
      await sleep(delayMs);
    }
  };

  return async <Name extends string>(state: unknown, questions: Record<Name, string>) => {
    const names = Object.keys(questions) as Name[];
    const body = JSON.stringify({
      model,
      state,
      questions: Object.fromEntries(
        names.map((name) => [name, { type: "noul", instructions: questions[name] }]),
      ),
    });

    const { answers } = answersSchema(names).parse(await post(body));

    return Object.fromEntries(names.map((name) => [name, answers[name]!.noul])) as Record<Name, number>;
  };
}
