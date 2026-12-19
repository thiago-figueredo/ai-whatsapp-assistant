import { z } from "zod";

export const evalEnv = z
  .object({
    GROQ_API_KEY: z.string().min(1),
    // Without the key, each verdict comes from the fallback.
    GONKA_API_KEY: z.string().optional(),
    JUDGE_MODEL: z.string().min(1).default("deepseek-ai/DeepSeek-V4-Flash-0731"),
    JUDGE_FALLBACK_MODEL: z.string().min(1).default("openai/gpt-oss-120b"),
    EVAL_REPETITIONS: z.coerce.number().int().min(1).default(5),
  })
  .parse(process.env);
