export const SCORER_KEYS = [
  "valid_output",
  "actions",
  "data",
  "format",
  "facts",
  "guardrails",
  "tone",
  "next_step",
] as const;

export type ScorerKey = (typeof SCORER_KEYS)[number];
