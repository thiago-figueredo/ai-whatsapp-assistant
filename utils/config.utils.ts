import type { z } from "zod";

export type ConfigResult<T> = { ok: true; value: T } | { ok: false };

// On ok: false the caller must skip the LLM call, because the business config is unusable.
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
