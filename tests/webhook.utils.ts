import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { vi } from "vitest";
import type { Intent } from "../schemas/intent-schema";

export const SECRET = "whsec_test";

// ---- Fixtures ----

export const intent: Intent = {
  intencao_principal: "saudacao",
  intencoes: ["saudacao"],
  nome: null,
  cidade: null,
  consumo_kwh: null,
  valor_conta_reais: null,
  dados_completos: false,
  chamar_equipe: false,
  resposta: "Como posso ajudar?",
  confianca: "alta",
};

export const metadata = { display_phone_number: "55", phone_number_id: "PNID" };

export const webhook = (value: object) => ({
  object: "whatsapp_business_account",
  entry: [{ id: "1", changes: [{ field: "messages", value }] }],
});

export const textMessage = webhook({
  metadata,
  messages: [{ from: "5599", id: "wamid.1", type: "text", text: { body: "oi" } }],
});

export const businessPhone = "5511000";

export const echoMessage = webhook({
  metadata: { display_phone_number: businessPhone, phone_number_id: "PNID" },
  message_echoes: [
    { from: businessPhone, to: "5599", id: "wamid.echo", type: "text", text: { body: "ola, aqui e a equipe" } },
  ],
});

// ---- Signed request ----

export type PostOptions = { secret?: string; ageSeconds?: number; sentBody?: string };

export function signedRequest(payload: unknown, options: PostOptions = {}) {
  const { secret = SECRET, ageSeconds = 0 } = options;
  const body = typeof payload === "string" ? payload : JSON.stringify(payload, null, 2);
  const timestamp = String(Math.floor(Date.now() / 1000) - ageSeconds);
  const signature = createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");

  return new Request("http://localhost/whatsapp/webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-datafy-timestamp": timestamp,
      "x-datafy-signature-256": `sha256=${signature}`,
    },
    body: options.sentBody ?? body,
  });
}

// ---- Fake Datafy server, so that no test sends a real WhatsApp message ----

export function createFakeDatafy() {
  const requests: { path?: string; authorization?: string; body: string }[] = [];
  const sentWamid = "wamid.sent";
  const defaultResponse = () => ({ messages: [{ id: sentWamid }] });

  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      requests.push({
        path: request.url,
        authorization: request.headers.authorization,
        body,
      });
      response.writeHead(fake.status, { "content-type": "application/json" });
      response.end(JSON.stringify(fake.responseBody));
    });
  });

  const fake = {
    requests,
    sentWamid,
    status: 200,
    responseBody: defaultResponse() as unknown,
    /** Starts the server and returns its base URL. */
    async listen() {
      await new Promise<void>((resolve) => server.listen(0, resolve));
      const { port } = server.address() as AddressInfo;
      return `http://localhost:${port}/v1`;
    },
    close: () => server.close(),
    reset() {
      requests.length = 0;
      fake.status = 200;
      fake.responseBody = defaultResponse();
    },
  };

  return fake;
}

// ---- Fake Gemini. axios does not use fetch, so this stub affects only the AI SDK ----

export function createFakeGemini() {
  const failingModels = new Set<string>();

  const fetch = vi.fn(async (url: string | URL | Request) => {
    if ([...failingModels].some((model) => String(url).includes(`/${model}:`))) {
      // 400 is not retried, so the test does not wait for the backoff.
      return Response.json({ error: { code: 400, message: "broken", status: "X" } }, { status: 400 });
    }

    return Response.json({
      candidates: [
        {
          content: { role: "model", parts: [{ text: JSON.stringify(intent) }] },
          finishReason: "STOP",
        },
      ],
    });
  });

  return {
    fetch,
    failingModels,
    calledModels: () => fetch.mock.calls.map(([url]) => String(url).match(/models\/(.+):/)?.[1]),
    reset() {
      fetch.mockClear();
      failingModels.clear();
    },
  };
}
