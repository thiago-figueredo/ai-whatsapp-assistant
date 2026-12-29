import { z } from "zod";
import { BUSINESS_NAMES } from "./names";

export const evalEnv = z
  .object({
    GROQ_API_KEY: z.string().min(1),
    OPENCODE_API_KEY: z.string().min(1),
    JEV_MODEL: z.string().min(1).default("jev-1.13-free"),
    JUDGE_MODEL: z.string().min(1).default("prime-intellect/intellect-4:free"),
    JUDGE_FALLBACK_MODEL: z.string().min(1).default("qwen/qwen3.8-27b"),
    JUDGE_LAST_FALLBACK_MODEL: z.string().min(1).default("openai/gpt-oss-120b"),
    EVAL_BUSINESS: z.enum(BUSINESS_NAMES).default("solar"),
    EVAL_REPETITIONS: z.coerce.number().int().min(1).default(5),
  })
  .parse(process.env);
