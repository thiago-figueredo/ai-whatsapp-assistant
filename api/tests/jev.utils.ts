import { vi } from "vitest";

export const questions = { facts: "Is it true?", tone: "Is it polite?" };

export const answersResponse = (facts: number, tone: number) =>
  Response.json({
    model: "jev-1.13-free",
    answers: { facts: { type: "noul", noul: facts }, tone: { type: "noul", noul: tone } },
    usage: { input_tokens: 10, output_tokens: 2 },
  });

export const failure = (status: number, headers: Record<string, string> = {}) =>
  new Response("busy", { status, headers });

export function createClientDeps(...responses: Response[]) {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => responses.shift()!);
  const sleep = vi.fn(async (_ms: number) => {});
  return { fetch, sleep, apiKey: "jev-key", model: "jev-1.13-free" };
}
