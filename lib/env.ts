import { z } from "zod";
import { parseEnv } from "../utils/env.utils";
import { ALLOWED_PHONES_SCHEMA } from "../utils/phone.utils";

export const envSchema = z.object({
  WHATSAPP_WEBHOOK_SECRET: z.string().min(1),
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().min(1),
  DATABASE_URL: z.string().min(1),
  CREDENTIALS_ENCRYPTION_KEY: z.string().min(32),
  DATAFY_BASE_URL: z.url(),
  KILO_MODEL: z
    .string()
    .min(1)
    .default("nvidia/nemotron-3-ultra-550b-a55b:free"),
  GEMINI_MODEL: z.string().min(1).default("gemini-3-flash-preview"),
  GEMINI_FALLBACK_MODEL: z.string().min(1).default("gemini-3.5-flash-lite"),
  ALLOWED_PHONES: ALLOWED_PHONES_SCHEMA,
  ADMIN_API_KEY: z.preprocess((value) => value || undefined, z.string().min(32).optional()),
  PORT: z.coerce.number().default(3000),
});

export const env = parseEnv(envSchema, process.env);
