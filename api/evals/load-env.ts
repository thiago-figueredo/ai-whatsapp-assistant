import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");
if (process.env.LANGSMITH_API_KEY) process.env.LANGSMITH_TRACING ??= "true";
