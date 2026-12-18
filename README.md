# WhatsApp AI assistant API

This API replaces the n8n workflow. It receives WhatsApp messages from Datafy, asks Gemini for a reply and sends the reply to the customer.

## Setup

```bash
bun install
cp .env.example .env   # then set the real values
bun run dev
```

`bun run dev` starts an ngrok tunnel and then the API. It prints the public webhook URL. Register that URL in the Datafy panel. You need the `ngrok` CLI with an authtoken (`ngrok config add-authtoken <token>`). With `NODE_ENV=production` it does not start ngrok.

## Tests

```bash
bun run test
```

Use `bun run test`, not `bun test`. `bun test` starts the Bun test runner, not Vitest.

## Webhook

`POST /whatsapp/webhook`

The API checks the signature that Datafy sends in `x-datafy-signature-256` and `x-datafy-timestamp`. Set `WHATSAPP_WEBHOOK_SECRET` to the `whsec_...` value from the **Webhooks** tab in the Datafy panel. The API rejects signatures older than 5 minutes.

Register this URL (HTTPS) in the Datafy panel, with the `messages` event.

| Response | Meaning |
| - | - |
| `200 { "received": n }` | `n` text messages were accepted. The API replies in the background. |
| `400` | The body is not a Datafy webhook. |
| `401` | The signature is missing, wrong or too old. |

The API ignores status events and messages without text.
