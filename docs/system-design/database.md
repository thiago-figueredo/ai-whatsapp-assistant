# The database, explained

Postgres holds everything: the setup of each business, the messages, and the queue of replies. The [full diagram](../../api/db/erd.mermaid) shows every column, type and key.

```mermaid
erDiagram
    businesses ||--o{ channels : has
    businesses ||--o{ workflows : has
    channels ||--o{ contacts : has
    contacts ||--o{ conversations : has
    workflows |o--o{ conversations : guides
    conversations ||--o{ messages : contains
```

**How to read it:** the side with the three lines is "many". A business has many channels, and each channel belongs to one business. A conversation can have no workflow, until the assistant knows what the customer wants.

## The six tables

| Table | One row is | Important columns |
| - | - | - |
| [businesses](../../api/db/schema/businesses.ts) | A business that uses the assistant | `summary` and `services` are the policies that the assistant answers from. `ai_assistant` has the language and the rules |
| [channels](../../api/db/schema/channels.ts) | A phone number of a business | `provider` and `external_id` find the channel of an incoming message. `provider_token` is encrypted |
| [workflows](../../api/db/schema/workflows.ts) | A kind of request, such as a return | `when_to_use` tells the model when to choose it. `intake_fields` lists the data to collect |
| [contacts](../../api/db/schema/contacts.ts) | A customer on one channel | `human_takeover_at` stops the assistant when a person takes over |
| [conversations](../../api/db/schema/conversations.ts) | One conversation with a customer | `collected_data` has the answers. `process_at` says when to reply |
| [messages](../../api/db/schema/messages.ts) | One message from the customer, the assistant or the team | `answered_at` marks what already has a reply. `status` follows the delivery |

## Decisions

| Decision | Why |
| - | - |
| The queue is one column, `conversations.process_at` | A new message moves the time forward, so several quick messages get one reply. The worker takes the conversations whose time has passed. There is no separate queue to run or to keep in sync |
| A partial index on `process_at` | The worker looks for work each second. The index has only the conversations that wait for a reply |
| Unique message id in each conversation | The provider can send the same event twice. The database refuses the copy |
| A reply is saved as `pending` before the send | After a crash, the system knows that a send was in progress. It marks the reply `unconfirmed` and does not send it twice |
| The key of a contact is the user id of the provider | Some customers have no visible phone number |
| `provider` is a value, not a table for each provider | A new channel, such as the web chat, needs a new row and not a new table |
| Provider tokens are encrypted with `pgcrypto` | A copy of the database does not show them |
| JSON only for data with a changing shape | Rules, intake fields and collected data are JSON. Zod checks the setup when the code reads it |
| A trigger keeps `updated_at` current | A change made with plain SQL also counts |

## Where it is in the code

- `api/db/schema/`: one file for each table.
- `api/db/migrations/`: one change for each file, in order.
- `api/db/repositories/`: the only code that runs queries. The services call it.
