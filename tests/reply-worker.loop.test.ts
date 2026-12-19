import { afterEach, describe, expect, it, vi } from "vitest";
import { startReplyLoop } from "../services/reply-worker.loop";
import type { ReplyWorkerService } from "../services/reply-worker.service";
import { logger } from "../lib/logger";

afterEach(() => vi.useRealTimers());

describe("startReplyLoop", () => {
  it("runs the worker every interval, survives an error and stops", async () => {
    vi.useFakeTimers();
    vi.spyOn(logger, "error").mockImplementation(() => {});
    const processDue = vi.fn().mockRejectedValueOnce(new Error("db down")).mockResolvedValue(0);

    const stop = startReplyLoop({ processDue } as unknown as ReplyWorkerService, 1000);
    await vi.advanceTimersByTimeAsync(3000);
    await stop();
    await vi.advanceTimersByTimeAsync(3000);

    expect(processDue).toHaveBeenCalledTimes(3);
  });

  it("does not queue a new tick while one is still running", async () => {
    vi.useFakeTimers();
    let finish = () => {};
    const processDue = vi.fn().mockImplementation(() => new Promise<void>((resolve) => (finish = resolve)));

    const stop = startReplyLoop({ processDue } as unknown as ReplyWorkerService, 1000);
    await vi.advanceTimersByTimeAsync(5000);
    finish();
    await stop();

    expect(processDue).toHaveBeenCalledTimes(1);
  });
});
