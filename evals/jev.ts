import { z } from "zod";
import { logger } from "../lib/logger";

const URL = "https://opencode.ai/inference/systemone/v1/systemone";
const MAX_RETRIES = 2;
const TIMEOUT_MS = 30_000;
const DEFAULT_WAIT_MS = 2_000;

type Deps = {
  apiKey: string;
  model: string;
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  sleep?: (ms: number) => Promise<unknown>;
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

const answersSchema = (names: string[]) =>
  z.object({
    answers: z.object(Object.fromEntries(names.map((name) => [name, z.object({ noul: z.number().min(0).max(1) })]))),
  });

export function createJev({
  apiKey,
  model,
  fetch = globalThis.fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}: Deps): Jev {
  const post = async (body: string) => {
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

      if (!isTransient(response.status) || attempt > MAX_RETRIES) {
        logger.warn({ event: "jev.failed", ...fields }, "Jev request failed");
        throw new Error(`Jev answered with status ${response.status}`);
      }

      const delayMs = waitMs(response);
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
