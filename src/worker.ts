import { db } from "../db/instance";
import { TransactionRunner } from "../db/repositories/transaction-runner";
import { env } from "../lib/env";
import { createGeminiGenerate, withFallback } from "../services/gemini.generate";
import { startReplyLoop } from "../services/reply-worker.loop";
import { ReplyWorkerService, type BusinessConfigSource } from "../services/reply-worker.service";
import { DatafyProvider } from "./whatsapp/datafy.provider";

// Step 7b replaces this with the business config loader. Until then every reply fails and retries.
const businessConfigNotWired: BusinessConfigSource = {
  load: async () => {
    throw new Error("The business config loader is not wired yet");
  },
};

const worker = new ReplyWorkerService({
  transactions: new TransactionRunner(db),
  provider: new DatafyProvider({ baseUrl: env.DATAFY_BASE_URL, webhookSecret: env.WHATSAPP_WEBHOOK_SECRET }),
  businessConfig: businessConfigNotWired,
  generate: withFallback(createGeminiGenerate(env.GEMINI_MODEL), createGeminiGenerate(env.GEMINI_FALLBACK_MODEL)),
  encryptionKey: env.CREDENTIALS_ENCRYPTION_KEY,
});

const stop = startReplyLoop(worker);
console.log("Reply worker is running");

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    await stop();
    process.exit(0);
  });
}
