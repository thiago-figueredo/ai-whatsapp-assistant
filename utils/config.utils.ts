import type { z } from "zod";

export type ConfigResult<T> = { ok: true; value: T } | { ok: false };

/**
 * Check a JSON column when the code reads it.
 * On invalid data, log the problem and return `ok: false`. The caller must not call the LLM.
 */
export function parseConfig<T extends z.ZodType>(
  schema: T,
  value: unknown,
  context: string,
): ConfigResult<z.infer<T>> {
  const result = schema.safeParse(value);
  if (!result.success) {
    console.error(`Invalid config: ${context}`, result.error.issues);
    return { ok: false };
  }
  return { ok: true, value: result.data };
}
