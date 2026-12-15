import { afterEach, describe, expect, it, vi } from "vitest";
import { startReplyLoop } from "../services/reply-worker.loop";
import type { ReplyWorkerService } from "../services/reply-worker.service";

afterEach(() => vi.useRealTimers());

describe("startReplyLoop", () => {
  it("runs the worker every interval, survives an error and stops", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const processDue = vi.fn().mockRejectedValueOnce(new Error("db down")).mockResolvedValue(0);

    const stop = startReplyLoop({ processDue } as unknown as ReplyWorkerService, 1000);
    await vi.advanceTimersByTimeAsync(3000);
    await stop();
    await vi.advanceTimersByTimeAsync(3000);

    expect(processDue).toHaveBeenCalledTimes(3);
  });
});
