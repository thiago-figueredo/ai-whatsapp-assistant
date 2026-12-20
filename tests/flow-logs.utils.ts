import { vi } from "vitest";
import type { UnitOfWork } from "../db/repositories/unit-of-work";
import { logger } from "../lib/logger";

export const failingUnitOfWork = (message: string) =>
  ({ run: () => Promise.reject(new Error(message)) }) as unknown as UnitOfWork;

export function captureLogs() {
  const info = vi.spyOn(logger, "info");
  const warn = vi.spyOn(logger, "warn").mockImplementation(() => {});
  const calls = () => [...info.mock.calls, ...warn.mock.calls] as unknown[][];

  return {
    messages: () => info.mock.calls.map((call: unknown[]) => call[call.length - 1]),
    fieldsOf: (message: string) => calls().find((call) => call[1] === message)?.[0],
  };
}
