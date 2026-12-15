import { z } from "zod";

export const envSchema = z.object({
  WHATSAPP_WEBHOOK_SECRET: z.string().min(1),
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().min(1),
  DATAFY_API_TOKEN: z.string().min(1),
  DATAFY_BASE_URL: z.url(),
  PORT: z.coerce.number().default(3000),
});

export const env = envSchema.parse(process.env);
