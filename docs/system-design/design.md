# System design: AI WhatsApp assistant

Status: decisions confirmed on 2026-12-15. The build plan is in `implementation-plan.md`.

## Decisions
1. **Hosting**: Railway. Two services from one repo and one `Dockerfile`: **API** (webhook, saves messages) and **worker** (answers). They talk through Postgres only.
2. **Timing**: reply 10 s after the last message of a customer (`processAt = lastMessage + 10 s`). The worker checks every 1 s. No maximum wait.
3. **Storage**: Postgres. ORM: Drizzle with the `postgres` (postgres.js) driver. Migrations by `drizzle-kit`. Not Bun's SQL driver.
4. **Answered tracking**: code sets `answeredAt` only on the messages sent to the LLM. The LLM gets history plus the new messages. It never decides what is answered. One group at a time per customer. A message that arrives during an LLM call goes to the next group.
5. **Conversation**: ends after 24 h with no message from anyone. Checked when a message arrives. The LLM gets all messages of the current conversation. Collected data is **not** copied to the next conversation.
6. **Webhook**: one global Datafy webhook (`PUT /channels/whatsapp/global-webhook`), one secret in an env var. Verify the signature first, then find the channel by `metadata.phone_number_id`. Do not also register per-number webhooks on the same URL. Stop the n8n workflow for these numbers.
7. **Senders**: customer = `value.messages`. Team (app or WhatsApp Web) = `smb_message_echoes` / `message_echoes`. Bot = no event; the worker saves it with the `wamid` from the send response. Ignore an echo whose `wamid` is already saved as bot. This needs coexistence mode on the number.
8. **Human stage** starts on: all intake fields filled (checked by code), `support`, a team reply, or a request for a person that the assistant cannot handle. On a request for a person, the assistant first asks what it is about. It handles the subject itself when a workflow or the business information covers it. It hands over when they do not, or when the customer asks again or does not want to explain. The stage is permanent. For now, only a team reply starts it in code: the business has no flow that tells the team, so `needs_human` is only recorded and the assistant continues to answer. A price question does not stop the bot. Return to bot only by SQL (`humanTakeoverAt = NULL`).
9. **Failures**: 3 retries (30 s, 2 min, 10 min), then `failedAt` and a log. No message to the customer, no alert. On a send timeout, do not resend.
10. **No team alert** in the MVP. The prompt must not say "Já avisei nossa equipe".
11. **Business-agnostic**, many businesses in one deployment. Businesses are added by SQL. Code validates JSON columns on read. Invalid config: log, no LLM call.
12. **Provider token** is stored per channel, encrypted with `pgcrypto` `pgp_sym_encrypt` (key from `CREDENTIALS_ENCRYPTION_KEY`). Check `log_min_error_statement` before inserting. Provider logic sits behind a `WhatsappProvider` adapter (`verifySignature`, `parseWebhook`, `sendText`).
13. **Message types**: text only. Image or audio is stored as a marker (`[image]`) and the LLM asks the customer to type.
14. **No bot status replies** for now.
15. **English, generic output schema**: `primary_intent`, `intents`, `collected_data`, `needs_human`, `reply`, `confidence`.
16. **No typing indicator** in the MVP.
17. **Docker**: the whole app runs in Docker. Local Postgres runs with `docker compose`. Tests use this Postgres.

## Tables
```
businesses:    id, name, email, summary, services (text[]), ai_assistant {language, guardrails[]}
channels:      id, businessId, provider, externalId (phone_number_id), phoneNumber, providerToken (bytea, encrypted)
workflows:     id, businessId, slug, whenToUse, intakeFields[], completionMessage, welcomeMessage (nullable)
               unique (businessId, slug)
               intakeField = { key, label, type, example }
contacts:      id, channelId, customerId, name (nullable), phone (nullable), humanTakeoverAt (nullable)
               unique (channelId, customerId)
conversations: id, contactId, workflowId (null until chosen), collectedData, processAt,
               lastMessageAt             -- latest conversation is current if lastMessageAt <= 24 h
messages:      id, conversationId, externalId, sender (customer|bot|team), fromPhone, toPhone,
               body, createdAt, answeredAt, failedAt, attempts
               unique (conversationId, externalId)
```
Notes: `customerId` is the provider user id (BSUID). Phone can be missing, so it is not the key. `from` and `to` are SQL reserved words, so use `fromPhone` and `toPhone`. `processAt` lives on the conversation. The worker answers only `sender = customer` rows with empty `answeredAt`. A new conversation of a contact with `humanTakeoverAt` set starts in the human stage. If no workflow fits, the bot answers from the business `summary` and `services` and `workflowId` stays empty. If the customer changes subject, switch workflow and keep data with the same key.

## Diagrams
`mvp-system-design.png`, `mvp-design-system-v2.png`. The v2 diagram says 30 s. The decision above (10 s) wins.
