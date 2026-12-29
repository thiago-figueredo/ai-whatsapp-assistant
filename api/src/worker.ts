import { db } from "../db/instance";
import { BusinessConfigRepository } from "../db/repositories/business-config.repository";
import { UnitOfWork } from "../db/repositories/unit-of-work";
import { env } from "../lib/env";
import { BusinessConfigService } from "../services/business-config.service";
import { createAssistantGenerate } from "../services/llm";
import { startReplyLoop } from "../services/reply-worker.loop";
import { ReplyWorkerService } from "../services/reply-worker.service";
import { DatafyProvider } from "./whatsapp/datafy.provider";
import { logger } from "../lib/logger";
import { traceRepository } from "../lib/telemetry";
import { startTelemetry } from "../lib/telemetry-sdk";
import { enableLlmTracing, flushTraces } from "../lib/tracing";
import { logCrashes } from "../utils/crash-logger.utils";

const telemetry = startTelemetry({ serviceName: "worker" });
logCrashes(logger, telemetry.shutdown);
enableLlmTracing();

const worker = new ReplyWorkerService({
  unitOfWork: new UnitOfWork(db),
  provider: new DatafyProvider({
    baseUrl: env.DATAFY_BASE_URL,
    webhookSecret: env.WHATSAPP_WEBHOOK_SECRET,
  }),
  businessConfig: new BusinessConfigService(traceRepository(new BusinessConfigRepository(db))),
  generate: createAssistantGenerate({
    kilo: env.KILO_MODEL,
    gemini: env.GEMINI_MODEL,
    geminiFallback: env.GEMINI_FALLBACK_MODEL,
  }),
  encryptionKey: env.CREDENTIALS_ENCRYPTION_KEY,
});

const stop = startReplyLoop(worker);
logger.info({ event: "worker.started" }, "Reply worker is running");

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    await stop();
    await Promise.all([flushTraces(), telemetry.shutdown()]);
    process.exit(0);
  });
}
