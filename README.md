# WhatsApp AI assistant API

This API replaces the n8n workflow. It receives WhatsApp messages from Datafy, asks Gemini for a reply and sends the reply to the customer.

## Setup

```bash
bun install
cp .env.example .env   # then set the real values
bun run dev
```

`bun run dev` starts an ngrok tunnel and then the API. It prints the public webhook URL. Register that URL in the Datafy panel. You need the `ngrok` CLI with an authtoken (`ngrok config add-authtoken <token>`). With `NODE_ENV=production` it does not start ngrok.

Datafy disables a webhook URL after continuous delivery failures. To enable it again, set `DATAFY_ACCOUNT_TOKEN` in `.env` (`sk_acct_...`, in Perfil in the Datafy panel), then run `bun run webhook:enable`.

## Tests

```bash
bun run test
```

Use `bun run test`, not `bun test`. `bun test` starts the Bun test runner, not Vitest.

## Evals

Evals check what the assistant answers. They call real models, so `bun run test` does not run them. Set `GROQ_API_KEY` (for the judge fallbacks) and `LANGSMITH_API_KEY` in `.env`. The judge uses a free model on the Kilo gateway. The free gateway has an hourly request limit, which the judge and the assistant share. The assistant uses Nemotron through the free Kilo gateway first and Gemini as the fallback, in the worker too. The gateway works without a key up to a limit (set `KILO_API_KEY` to use an account), and the model provider can log the prompts and use them for training.

| Command | What it does |
| - | - |
| `bun run eval:judge` | Checks that the judge agrees with the marked examples. |
| `bun run eval:once` | Runs each case once. Use it while you change code. |
| `bun run eval` | Runs each case 5 times. Run it before a PR that changes the prompt, the model or the model SDK. |

The cases and pass levels are in [evals/cases.md](evals/cases.md).

## Prompt versions

The code is the source of the prompt. After a prompt change, run `bun run prompt:push`. It saves the prompt as a new commit of the private `whatsapp-ai-assistant` prompt in LangSmith, with placeholders in place of the business data. It needs `LANGSMITH_API_KEY`. Each eval run records the same id as `promptVersion` in its metadata. The app does not read the prompt from LangSmith.

## Traces

Set `LANGSMITH_TRACING=true`, `LANGSMITH_API_KEY` and `LANGSMITH_PROJECT` on the worker service. Each reply becomes a `whatsapp-reply` run in LangSmith, with one child run for each model call, the failed ones too. The runs of one conversation form a thread. The traces contain the system prompt and the customer messages.

## Observability

Local only. See `docs/adr/0001-opensearch-for-observability-langsmith-for-evals.md`.

```sh
bun run dev:all              # Postgres, migrations, OpenSearch stack (about 2 GB of memory), ngrok, API and worker
bun run observability:down   # Ctrl+C stops the API and the worker, not the containers
bun run db:down
```

The API and the worker send data only when `.env` has `OTEL_EXPORTER_OTLP_ENDPOINT="http://127.0.0.1:4318"`.

Each step and sub-step of the webhook and worker flows writes a log. To find a problem, open http://localhost:5601, go to Discover, set the time range and search for the `conversationId` in quotes:

- `logs-otel-v1*`: API and worker logs.
- `otel-v1-apm-span*`: webhook request, queries, model calls and WhatsApp send. Open the `traceId` in Observability > Trace Analytics to see one request or job as a whole.

The API and the worker log each query as `DB query: <SQL>`, without the parameter values. The log also has the row count, `durationMs` and `waitMs` (the wait for a connection). A failed query is `DB query failed: <SQL>`. Queries outside a request or job, such as the worker claim every second, show only with `LOG_LEVEL=debug`.

The data is deleted after 14 days. The API logs always have the webhook body (`attributes.body` of `Webhook received`, the first log of a request; it has no `conversationId`, so search for its `traceId`), also in production and for requests with a wrong signature. The body has customer phone numbers and message text.

## Workflows API

Set `ADMIN_API_KEY` (32 or more characters) on the API service. Without it, these endpoints answer 401.

| Endpoint | Body | Answer |
|---|---|---|
| `POST /workflows` | `businessId`, `slug`, `title`, `whenToUse`, `intakeFields`, `completionMessage` | 201 with the `id` |
| `PUT /workflows/:id` | the same, without `businessId` | 200 with the `id` |

Send the key in the `x-admin-key` header. `title` has at most 20 characters. An intake field has `key`, `label`, `example` and `type`: `text`, `number`, `date`, `email` or `choice`. A `choice` field also has `options`, a list of texts.

## Allowed phones

Set `ALLOWED_PHONES` on the API service to answer only some phones. Separate the numbers with commas and include the country code. Empty or not set means that the assistant answers everyone.

The API saves nothing for other phones: no contact, no conversation and no message. It still returns `200`, so Datafy does not send the message again.

Write each number as WhatsApp sends it. Some Brazilian numbers arrive without the ninth digit, so check `contacts.phone` in the database.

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
