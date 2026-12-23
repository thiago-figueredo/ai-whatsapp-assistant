# Portfolio demo: Release 1 plan

Status: approved, 2026-12-23. Step 1 is in review. The terms are defined in `CONTEXT.md`.

## Goal
A recruiter opens one link and sees the assistant work in less than one minute, without WhatsApp. An engineering manager can then see how it works and how it is tested.

First sentence of the page: "AI customer service that answers from your business rules, collects what your team needs, and knows when a person should take over."

## Decisions
1. **Readers**: both, in layers. The recruiter first, then the engineering manager.
2. **Demo Business**: Cartwell, a general online store with an invented brand. It delivers only in the United States, so that its rules do not conflict with the Brazilian law on online purchases. Its one-page policy is modeled on real public policies and written in our own words. The page has a "Demo" label and never says or suggests that the store is a client.
3. **No RAG**: the full policy is in the business summary. This version is the baseline for a later comparison. ADR 0003 stays proposed.
4. **No actions**: the assistant answers, collects data and finds the moment for a person. Tool calls belong to a different project.
5. **Workflows of the store**: "Ask a question" (no fields) and "Request a return" (order number, item, reason).
6. **Same pipeline**: the web chat is a second channel. It uses the same database, worker, prompt and reply service as WhatsApp.
7. **Models**: only free models with terms that forbid training on the prompts. Groq is the first choice. Demo messages never go to Kilo or to the free Gemini quota.
8. **At the free limit**: the page shows recorded conversations and says that they are recorded.
9. **Handover**: when a Workflow covers a problem, the assistant collects its data first, and the handover comes when the data is complete. When no Workflow covers it, or when there is a danger, the handover comes at once. In the demo no person answers. The page shows a card that says so, with the summary that a team would get.
10. **Languages**: English and Portuguese. Order: the link (`/en`, `/pt`), the saved choice, the browser language, English. The assistant replies in the language of the message, or in the page language when that is not clear. The policy is in English only.
11. **Code**: a public repo, with the page in `web/`, built with Next.js. The page runs on Vercel, the API and the worker on Railway.
12. **Eval results**: the numbers are only in the README. The site explains how the evals work, without numbers.

## Not in Release 1
- RAG, sources of an answer, uploaded documents
- Tool calls and order lookup
- Healthcare, recruiting and finance
- "Create your own business"
- Team inbox

## Page
1. First screen: the title, name and role, links (GitHub, LinkedIn, CV), and a phone with an open chat and three ready questions. The layout and the colors are in `docs/design/release-1-ui.html`: green on warm white, with a dark box for the debug mode. The green is not the WhatsApp green, so that the page does not look official.
2. Debug mode: a switch on the first screen, off by default. When it is on, the chat moves to the center and each reply shows "Behind this reply": Understand, Check, Answer. A line above the messages shows the workflow, the collected data and the handover. `#debug` in the link opens the page with the mode on. It shows only data that the system saved, never "the model's thoughts".
3. "How I built it": short stories from `docs/explanations/`, about 2 minutes each, with a link to the full page. The stories do not use the name of a real company.
   - How I test the AI
   - The model that answered after 5 minutes
   - The reply that a customer could get twice
   - One reply for many messages
4. Contact.

## Steps
Each step is test-first, has its own PR and ends with a review gate. Each new flow step writes a log.

### Step 1: Store content and eval cases
- Write the policy, the workflows and the guardrails of the store. Add a seed file.
- Let the evals run for a chosen business. Keep the 21 solar cases. The judges accept only Portuguese today, and the format check knows only the solar field names.
- Write 14 store cases, critical and normal, in English and Portuguese.
- Change the handover rule in the code and in the prompt (decision 9). Today each reported problem goes to a person at once.
- Run the 21 solar cases again. Case 3 (burning smell) and case 4 (system stopped) must still hand over at once.
- **Review gate**: read the policy and the cases, and the results of the solar cases.

### Step 2: Free model
- Add Groq as an assistant model, and choose the models with settings.
- Compare `gpt-oss-120b` and `qwen3.8-27b` on the store cases: passes, reply time and tokens.
- Remove the chosen model from the judge fallbacks, so that no model judges itself.
- Confirm the free limits in the Groq console, and turn on zero data retention.
- **Review gate**: the comparison, and the choice of the model.

### Step 3: Reply language
- Pass the language of the page to the prompt. Today each business has one fixed language.
- WhatsApp channels keep the current behavior.
- **Review gate**: evals of the store and of the solar business.

### Step 4: Web channel
- Add a web provider next to Datafy. Choose the provider from `channels.provider`, in the inbound service and in the worker.
- Endpoints to start a conversation, send a message and read new messages. The page asks for new messages every second. A random session id gives access to one conversation only.
- Set the reply wait for each channel: 10 s for WhatsApp, 1 s for the web.
- The worker answers several conversations at the same time, with a limit.
- **Review gate**: a message goes from the endpoint to the saved reply.

### Step 5: Reply details
- Save with each reply: intent, workflow, handover flag, code corrections, model, fallback, time and tokens.
- An endpoint returns these details for the conversation of the session.
- **Review gate**: the saved details match the logs.

### Step 6: Limits and privacy
- Limit the messages for each visitor and day (first value: 20), the message length, and the total for each day. Add a bot check.
- Return a clear "limit reached" answer, so that the page can show the recorded conversations.
- Delete demo conversations after 24 hours.
- A notice next to the chat: do not write personal data, and how long the text is kept. It names each service that gets the text, including LangSmith if traces are on.
- **Review gate**: a test that passes the limit, and the text of the notice.

### Step 7: The page
- `web/` with Next.js: first screen, chat, "Behind the reply", handover card, language selector.
- Record conversations with the real assistant, in both languages.
- Check a phone screen, the keyboard and a screen reader.
- **Review gate**: a person who does not know the project tests it without help.

### Step 8: Stories and README
- Write the four stories in both languages. Check each fact against the code and the eval files.
- New README: what it is, link to the demo, diagram, current eval results with date and model, stories, then the setup.
- Add a description and a link to the GitHub repo.
- Replace the name of the solar company in the public files with an invented one, unless the company agrees.
- **Review gate**: read everything as a recruiter, then as an engineering manager.

### Step 9: Deploy
- A demo deployment of the same code, with its own database, apart from customers.
- An uptime check on the page and on one test reply.
- **Review gate**: the full path works from a phone on a mobile network.

## Order
Steps 1 and 2 come first, because the page has no value if the free model fails the cases. Steps 3 to 6 follow in sequence. Step 7 can start after step 5. Step 8 can start after step 2. Step 9 is last.

## Done when
- A visitor gets a useful reply with one click, in both languages.
- Each Eval Case of the store meets its level with the model of the demo.
- The page works when the free limit is reached.
- Every claim on the page is true and can be checked in the repo.

## Open questions
- Domain, and the links to LinkedIn and the CV.
