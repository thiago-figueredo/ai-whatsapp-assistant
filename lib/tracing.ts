import { registerTelemetry } from "ai";
import { Client } from "langsmith";
import { LangSmithTelemetry } from "langsmith/experimental/vercel";
import { traceable } from "langsmith/traceable";

// Nothing is sent unless LANGSMITH_TRACING is "true".
const client = new Client();

export const enableLlmTracing = () => registerTelemetry(LangSmithTelemetry({ client }));

export const traceReply = <T>(conversationId: string, reply: () => Promise<T>) =>
  traceable(reply, { name: "whatsapp-reply", client, metadata: { thread_id: conversationId } })();

export const flushTraces = () => client.awaitPendingTraceBatches();
