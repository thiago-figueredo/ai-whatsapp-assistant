import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export const SECRET = "whsec_test";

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

export const statusEvent = (status: "sent" | "delivered" | "read" | "failed", id = "wamid.sent") =>
  webhook({
    metadata,
    statuses: [
      {
        id,
        status,
        timestamp: "1789529602",
        recipient_id: "5599",
        ...(status === "failed"
          ? { errors: [{ code: 131047, title: "Re-engagement message", error_data: { details: "window closed" } }] }
          : {}),
      },
    ],
  });
