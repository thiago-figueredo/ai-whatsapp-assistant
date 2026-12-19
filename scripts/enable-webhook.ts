// Enables the Datafy webhooks of this app again. Datafy disables a URL after continuous delivery failures.
// https://developers.datafyapi.com.br/api-reference/administracao/editar-webhook
import axios from "axios";
import { z } from "zod";

const WEBHOOK_PATH = "/whatsapp/webhook";

const CHANNELS = z.object({
  channels: z.array(z.object({ id: z.string(), name: z.string().nullish() })),
});

const WEBHOOKS = z.array(
  z.object({
    id: z.string(),
    url: z.string(),
    events: z.array(z.string()),
    enabled: z.boolean(),
  }),
);

const token = process.env.DATAFY_ACCOUNT_TOKEN;
if (!token) throw new Error("Set DATAFY_ACCOUNT_TOKEN (sk_acct_..., in Perfil in the Datafy panel)");

// The administration API has no "/v1" prefix.
const { origin } = new URL(process.env.DATAFY_BASE_URL ?? "https://cloud.datafyapi.com.br");

const datafy = axios.create({
  baseURL: origin,
  timeout: 30_000,
  headers: { Authorization: `Bearer ${token}` },
});

// An axios error holds the request headers, and a crash prints them with the token.
datafy.interceptors.response.use(undefined, (error) => {
  if (!axios.isAxiosError(error)) throw error;
  const { config, response } = error;
  throw new Error(
    `${config?.method?.toUpperCase()} ${config?.url} ${response?.status ?? error.code}: ${JSON.stringify(response?.data)}`,
  );
});

const { channels } = CHANNELS.parse((await datafy.get("/channels/whatsapp")).data);
let found = 0;

for (const channel of channels) {
  const path = `/channels/whatsapp/${encodeURIComponent(channel.id)}/webhooks`;

  for (const webhook of WEBHOOKS.parse((await datafy.get(path)).data)) {
    // Other URLs on the channel belong to other systems. Do not change them.
    if (!new URL(webhook.url).pathname.endsWith(WEBHOOK_PATH)) continue;
    found++;

    const label = `${channel.name ?? channel.id}: ${webhook.url}`;
    if (webhook.enabled) {
      console.log(`Already enabled. ${label}`);
    } else {
      await datafy.patch(`${path}/${encodeURIComponent(webhook.id)}`, { enabled: true });
      console.log(`Enabled. ${label}`);
    }

    if (!webhook.events.includes("messages")) {
      console.warn(`  Warning: this webhook does not receive the "messages" event.`);
    }
  }
}

if (found === 0) throw new Error(`No webhook URL ends with ${WEBHOOK_PATH}`);
