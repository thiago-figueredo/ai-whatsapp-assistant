# Implementation plan: AI WhatsApp assistant

Source: handoff of 2026-12-15 (decisions 1-15). Each step ends with a review gate. One step = one commit. Each step is test-first (Vitest, `bun run test`).

## Step 0: Prepare the repo
- Stop ignoring `docs/system-design` in `.gitignore`. Keep the other `docs/**` rules as the user wants.
- Save the decisions as `docs/system-design/design.md` (from the handoff).
- Commit the existing `tsconfig.json` change in this step (user decision).
- Add dependencies: `drizzle-orm`, `postgres`, `drizzle-kit` (dev).
- Docker: `Dockerfile` for the app (one image, two start commands: API and worker) and `docker-compose.yml` with Postgres for local dev and tests. Railway builds from the same `Dockerfile`.
- **Review gate**: design doc is correct; dependencies are accepted.

## Step 1: Schema and migrations
- Drizzle schema for: `businesses`, `channels`, `workflows`, `contacts`, `conversations`, `messages` (exact shape in the design doc).
- Unique keys: `(businessId, slug)`, `(channelId, customerId)`, `(conversationId, externalId)`.
- `channels.provider_token` is `bytea` (encrypted with `pgcrypto`). Migration creates the `pgcrypto` extension.
- `src/db.ts`: postgres.js client, built from `DATABASE_URL`.
- Zod schemas that validate the JSON columns on read (`ai_assistant`, `intakeFields`).
- Seed script with one business, one channel, one workflow (SQL, by hand).
- Tests: migrations run on an empty database; unique keys reject duplicates.
- **Review gate**: read the generated SQL migration.

## Step 2: Provider token encryption
- Run `SET log_min_error_statement = 'panic'` alone and check that it works.
- `channels` insert and read helpers: `pgp_sym_encrypt` in the INSERT, `pgp_sym_decrypt` in the SELECT. Key from `CREDENTIALS_ENCRYPTION_KEY`.
- Remove `DATAFY_API_TOKEN` from the code and the env.
- Tests: round trip works; wrong key fails; the token does not appear in logs.
- **Review gate**: confirm the log setting works on Railway Postgres.

## Step 3: `WhatsappProvider` adapter
- Interface: `verifySignature`, `parseWebhook`, `sendText`.
- Datafy adapter built from the current code (`signature.utils.ts`, webhook schema, `whatsapp-service.ts`).
- `parseWebhook` returns normalized events: `customer` message, `team` echo (customer id from `to` / `to_user_id`), with `externalId` (wamid), phones, body.
- Non-text types become a marker (`[image]`, `[audio]`).
- `sendText` returns the `wamid`.
- Tests: reuse the fake Datafy server in `tests/webhook.utils.ts`; add echo and non-text cases.
- **Review gate**: the event shape and the adapter interface.

## Step 4: Webhook saves messages
- `POST /whatsapp/webhook`: verify the signature first (global secret), then find the channel by `phone_number_id`. Unknown channel: log and return 200.
- Find or create the contact. Find the latest conversation of the contact. Reuse it if its `lastMessageAt` is 24 h old or less. Else open a new one. A conversation has no end field.
- Insert the customer message. A duplicate `externalId` is ignored (idempotent).
- Set `processAt = now + 10 s` on the conversation.
- The API no longer calls the LLM.
- Tests: duplicate delivery; new conversation after 24 h; a second message moves `processAt`; bad signature gives 401.
- **Review gate**: behavior of conversation open/close.

## Step 5: Echo handling and human stage
- Team echo: save as `sender = team`, set `contacts.humanTakeoverAt` if empty.
- Bot echo: ignore when the `wamid` is already saved as `bot`.
- New conversation of a contact with `humanTakeoverAt` starts in the human stage.
- Tests: team reply sets `humanTakeoverAt`; bot echo does not; the human stage persists across conversations.
- **Review gate**: confirm echo behavior on a real number (coexistence mode). This is a manual test.

## Step 6: Worker (claim, LLM, send)
- New entry point `src/worker.ts`; Railway start command for the second service.
- Every 1 s: claim conversations with `processAt <= now` using `FOR UPDATE SKIP LOCKED`. One group per customer at a time.
- Skip the LLM when the contact is in the human stage (mark messages as answered, no reply).
- Build the LLM input: all messages of the conversation (history) plus the unanswered customer messages.
- Send the reply, save it as `sender = bot` with the `wamid`, set `answeredAt` on the sent group only.
- Retries: 30 s, 2 min, 10 min, then `failedAt` and a log. On a send timeout, do not resend.
- Messages that arrive during an LLM call go to the next group.
- Tests: fake Gemini and fake Datafy; two workers do not double-answer; retry schedule; timeout does not resend.
- **Review gate**: the claim query and the failure paths.

## Step 7: Generic prompt and English schema
- New output schema: `primary_intent`, `intents`, `collected_data`, `needs_human`, `reply`, `confidence`.
- Rewrite the prompt to be business-agnostic. It reads from the business `summary` and `services`, `ai_assistant`, and the `workflows`.
- Remove: photo requests, "Já avisei nossa equipe", the price rule that forces a human.
- Code (not the LLM) computes "all intake fields filled" and sets `humanTakeoverAt`. It also sends `completionMessage`.
- Workflow choice: set `workflowId`; if the subject changes, switch and keep data with the same key. No fit: answer from the business `summary` and `services`.
- Tests: fake Gemini outputs drive the state changes; invalid config logs and makes no LLM call.
- **Review gate**: read the final prompt in full.

## Step 7c: Business config loader
- `BusinessConfigService.loadForChannel(channelId)` loads the business and its workflows for a channel, validates them with the 7a schemas and returns `ConfigResult<{ business, workflows }>`.
- `BusinessConfigRepository` holds the two queries. A business with no workflow gives an empty list.
- Tests: happy path, no workflow, other business isolation, order, invalid config logs and fails, unknown channel.
- Step 7b calls it and adds the conversation state.

## Step 8: Deploy on Railway
- Two services, one repo, one `Dockerfile`: API (`bun run src/index.ts`) and worker (`bun run src/worker.ts`). Each service sets its own start command.
- Env: `DATABASE_URL`, `CREDENTIALS_ENCRYPTION_KEY`, webhook secret, Gemini key.
- Run migrations on deploy.
- Register the global Datafy webhook (`PUT /channels/whatsapp/global-webhook`). Stop the n8n workflow for these numbers.
- Insert the first business by SQL.
- Manual end-to-end test on a real number.
- **Review gate**: the checklist and the end-to-end result.

## Decisions from review
- Postgres tests: local Postgres in Docker (`docker-compose.yml`).
- The whole app runs in Docker. Same image for local and Railway.
- `tsconfig.json` change: committed in Step 0.
- Step 7 splits in two: 7a (prompt and output schema, no database) and 7b (wire into the worker, after Step 6).

## Order and parallel work
| Wave | Steps | Why |
|---|---|---|
| 1 | 0 | Sets dependencies, Docker, docs. Everything needs it. |
| 2 | 1, 3, 7a | 1 is the schema. 3 and 7a need no database. They touch different files. |
| 3 | 2, 4 | 2 needs the `channels` table. 4 needs the schema (1) and the adapter (3). Different files. |
| 4 | 5, 6 | 5 edits the webhook handler written in 4. 6 needs 2, 3 and 7a. Different files. |
| 4 | 7c | Config loader. Only new files, so it runs next to 5 and 6. |
| 5 | 7b | Needs the worker (6) and 7c. |
| 6 | 8 | Needs everything. |

Rules for parallel work: each agent works in its own git worktree and branch. Merge in step order. Shared files (`src/db.ts`, `tests/*utils.ts`) belong to Step 1 and Step 3 only; others add new files.

## Open questions
- None. All questions are decided.

## Decided in review (later)
- Typing indicator: SKIPPED for now. Not in the MVP. The call details below are kept for a later version.
- Collected data is NOT copied to the next conversation (MVP).
- Typing indicator, if built: `POST /v1/{phone_number_id}/messages` with `status: read`, `message_id` = last customer `wamid`, `typing_indicator: {type: text}`. Send it when the worker claims the group. Do not send it for contacts in the human stage. Ignore failures.
