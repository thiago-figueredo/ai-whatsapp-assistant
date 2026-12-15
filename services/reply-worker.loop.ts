import type { ReplyWorkerService } from "./reply-worker.service";

export function startReplyLoop(worker: ReplyWorkerService, intervalMs = 1000) {
  let stopped = false;
  let running = Promise.resolve();

  const tick = async () => {
    try {
      await worker.processDue();
    } catch (error) {
      console.error("Worker tick failed:", error instanceof Error ? error.message : error);
    }
  };

  const timer = setInterval(() => {
    if (stopped) return;
    running = running.then(tick);
  }, intervalMs);

  return async () => {
    stopped = true;
    clearInterval(timer);
    await running;
  };
}
