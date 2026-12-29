import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["evals/**/*.eval.ts"],
    setupFiles: ["./evals/load-env.ts"],
    reporters: ["langsmith/vitest/reporter"],
    fileParallelism: false,
    // A judge call can wait for the Groq rate limit.
    testTimeout: 10 * 60 * 1000,
  },
});
