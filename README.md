# Baton: AI customer service that knows when to bring in your team

Baton answers customers on WhatsApp from the policies of a business. It collects the details that the team needs, and it hands the conversation to a person when a person must decide.

I designed and built it from end to end: the API, the queue, the AI part, the evals and the page. "Baton" is a working name.

![The product page. A conversation about a broken mug ends in a yellow handover card with the item, the reason and the order number.](docs/design/page-home.png)

> **Status.** The WhatsApp API and the worker are deployed. The web demo is in progress: its replies are samples until the web channel is ready. Cartwell, the store in the demo, is fictional and not a client.

## The problem

A language model can write a good reply. That is the easy part. A business also needs answers to these questions:

| Question | Answer in this project |
| - | - |
| What if the model invents a price or a promise? | [Evals](api/evals/cases.md) run real models on fixed conversations. Critical cases must pass every run. |
| What if the model forgets to call a person? | Code checks the output and [corrects the handover](api/services/ai-assistant-reply.service.ts) for a problem that no workflow covers. |
| What if the customer sends five short messages? | The worker waits for a pause and sends one reply for all of them. |
| What if the worker stops during a send? | The reply is [saved before the send](api/services/reply-worker.service.ts). An unclear send is marked for a check, and the customer does not get it twice. |
| What if the model provider is down? | A second and a third model take over. After that, there are retries with longer waits. |

## How it works

```mermaid
flowchart LR
    C([Customer]) -- WhatsApp --> A[API<br/>checks the signature,<br/>saves the message]
    A --> P[(Postgres<br/>messages and queue)]
    P --> W[Worker<br/>one reply for each<br/>group of messages]
    W --> M[Model<br/>with two fallbacks]
    M --> G[Checks in code<br/>schema, handover, format]
    G --> O[Save the reply,<br/>then send it]
    O -- WhatsApp --> C
```

- **The API and the worker share only Postgres.** The API answers the webhook fast. A slow model never blocks it.
- **Postgres is also the queue.** The worker claims a conversation with `FOR UPDATE SKIP LOCKED` and a lease, so there is no other service to run.
- **A business is data, not code.** Its policies, workflows and rules are rows in the database.

Every step writes a log, with a reason when a step is skipped or tried again. In the local setup, OpenTelemetry sends logs and traces to OpenSearch. In production, the AI traces go to LangSmith.

## Evals

The evals check what the assistant says. Code checks the actions, the collected data and the format. A second model judges facts, rules, tone and the next step.

| Business | Cases | Latest full run (5 runs for each case) |
| - | - | - |
| Solar energy, in Portuguese | 21 | 105 of 105 passed, 2026-12-23 |
| Demo store, in English | 14 | Not run yet. It comes with the choice of the demo model |

The first model of that run was Nemotron 3 Ultra, with Gemini as the fallback. The prompt changed after it, so the next full run is before the live demo. [The cases of the store](api/evals/store/cases.md) are the easiest to read.

## The demo chat

Each reply can show its steps: what the assistant understood, what the code checked, and how the reply was sent.

![The demo chat with the steps of a reply open.](docs/design/page-chat.png)

## For engineers

| Start here | What you find |
| - | - |
| [reply-worker.service.ts](api/services/reply-worker.service.ts) | Claims, leases, message groups, retries and the safe send |
| [ai-assistant-reply.service.ts](api/services/ai-assistant-reply.service.ts) | The model call, and the checks after it |
| [evals/](api/evals/) | Cases, scorers, judges and the pass gate |
| [chat-provider.tsx](web/components/chat/chat-provider.tsx) | Sending in order, and safe retries in the browser |
| [docs/adr/](docs/adr/) | Decisions, with the options that I rejected |
| [design.md](docs/system-design/design.md) | The system design |

**API:** TypeScript, Bun, Elysia, Postgres, Drizzle, Vercel AI SDK, Zod, OpenTelemetry, LangSmith, Docker, Railway

**Page:** Next.js, React, Tailwind CSS, shadcn/ui, TanStack Query

**Tests:** 524 for the API, with a real Postgres, and 27 for the page. The evals are separate.

## Local setup

The [license](LICENSE) lets you read the code here, but not run or copy it without my permission. With permission, the page needs no keys:

```bash
cd web
bun install
bun run dev
```

Then open http://localhost:3100. For the API, see [api/README.md](api/README.md).

## What it does not do yet

- It cannot look up an order or do an action. It answers, collects data and hands over.
- It does not send an alert to the team at a handover.
- It reads only text. For an image or an audio message, it asks the customer to type.

The next steps are in the [release plan](docs/system-design/portfolio-release-1.md).

## Who built it

Thiago Figueredo, AI engineer. [More projects on GitHub](https://github.com/thiago-figueredo).

