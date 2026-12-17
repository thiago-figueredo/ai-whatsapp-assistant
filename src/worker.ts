import { db } from "../db/instance";
import { BusinessConfigRepository } from "../db/repositories/business-config.repository";
import { UnitOfWork } from "../db/repositories/unit-of-work";
import { env } from "../lib/env";
import { BusinessConfigService } from "../services/business-config.service";
import { createGeminiGenerate, withFallback } from "../services/gemini.generate";
import { startReplyLoop } from "../services/reply-worker.loop";
import { ReplyWorkerService } from "../services/reply-worker.service";
import { DatafyProvider } from "./whatsapp/datafy.provider";

const worker = new ReplyWorkerService({
  unitOfWork: new UnitOfWork(db),
  provider: new DatafyProvider({ baseUrl: env.DATAFY_BASE_URL, webhookSecret: env.WHATSAPP_WEBHOOK_SECRET }),
  businessConfig: new BusinessConfigService(new BusinessConfigRepository(db)),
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
