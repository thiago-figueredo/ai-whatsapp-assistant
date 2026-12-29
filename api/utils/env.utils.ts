import type { z } from "zod";

export function parseEnv<Schema extends z.ZodType>(
  schema: Schema,
  source: Record<string, string | undefined>,
): z.output<Schema> {
  const result = schema.safeParse(source);
  if (result.success) return result.data;

  const lines = result.error.issues.map((issue) => {
    const name = issue.path.join(".");
    return `- ${name}: ${source[name] === undefined ? "missing" : issue.message}`;
  });
  throw new Error(`Invalid environment variables:\n${lines.join("\n")}`);
}
