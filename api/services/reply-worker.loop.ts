import type { ReplyWorkerService } from "./reply-worker.service";
import { logger } from "../lib/logger";
import { errorFields } from "../utils/error.utils";

export function startReplyLoop(worker: ReplyWorkerService, intervalMs = 1000) {
  let stopped = false;
  let busy = false;
  let running = Promise.resolve();

  const tick = async () => {
    try {
      await worker.processDue();
    } catch (error) {
      logger.error({ event: "worker.tick_failed", ...errorFields(error) }, "Worker tick failed");
    }
  };

  const timer = setInterval(() => {
    if (stopped || busy) return;
    busy = true;
    running = tick().finally(() => {
      busy = false;
    });
  }, intervalMs);

  return async () => {
    stopped = true;
    clearInterval(timer);
    await running;
  };
}
