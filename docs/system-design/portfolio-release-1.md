# Portfolio demo: Release 1 plan

Status: approved, 2026-12-23. Order changed, 2026-12-29. Step 1 is in review. The terms are defined in `CONTEXT.md`.

## Goal
A recruiter opens one link and sees the assistant work in less than one minute, without WhatsApp. An engineering manager can then see how it works and how it is tested.

Title of the page: "AI customer service that knows when to bring in your team".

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
10. **Language**: English only, for the page and for the store. The store answers in English also when the visitor writes in Portuguese. The solar business keeps Portuguese.
11. **Code**: a public repo, with the API in `api/` and the page in `web/`, built with Next.js. The page runs on Vercel, the API and the worker on Railway.
12. **Eval results**: the README shows the cases, without the numbers of the runs (changed on 2026-12-29). The numbers are in `docs/explanations/evals.html` and `api/evals/store/cases.md`. The site explains how the evals work, without numbers.
13. **Chats of a Visit**: they survive a reload and the Back button, and end when the tab closes. The address stays `/demo`, so that the id of a conversation is never in a link, in the browser history or in a server log.
14. **Page stack**: Next.js, Tailwind CSS, shadcn/ui and TanStack Query (React Query), in TypeScript. TanStack Query asks for new messages, so the web channel can replace the sample data behind it. The page has its own colors, sizes and corners (decision 17). The shadcn/ui parts use those values, not their own style.
15. **Movement**: each movement shows what changed: the message box that moves to the chat, new messages, the reply that replaces "Working", and parts that open and close. The first screen shows its example conversation message by message, one time. No scroll effects and no animation library. With reduced motion, nothing moves.
16. **Contact**: the footer has an email icon and a LinkedIn icon. It has no links to GitHub or a CV. The addresses are environment variables, and never in the repo.
17. **Visual style** (2026-12-29, replaces the look of the drawing): black and white, in the style of lucasalbuquerque.me/palestras, chosen by the user. Space Grotesk for titles, DM Sans for text, white round buttons, thin lines between rows. Yellow is the only color, and it appears only when a person takes over. An error is red. We copy the style, not the text, logo or photo of that site. The values are in `web/app/globals.css`.

## Not in Release 1
- RAG, sources of an answer, uploaded documents
- Tool calls and order lookup
- Healthcare, recruiting and finance
- "Create your own business"
- Team inbox

## Page
The drawings are in `docs/design/release-1-ui.html`: home page, demo chat, flow and design system. Changed on 2026-12-29: the demo is a full-page chat, not a phone on the first screen. Approved on 2026-12-29.
1. Home page (`/`): a product page in the voice of a real business. The product has a name ("Baton" is a working name). It shows the title, a message box, three suggested questions, and three product parts: each reply is checked, the team steps in, one reply for many messages. The page is neutral. It has no WhatsApp green, so that the page does not look official. Yellow means that a person takes over.
   - The page stays honest. It says that Cartwell is a fictional store, that nobody replies in the demo, and that the product is a portfolio project of Thiago Figueredo. No invented customers, reviews, numbers, prices or certificates.
2. Demo (`/demo`): a full-page chat with a menu (new chat, recent chats of this visit, links to the home page). A message from the home page opens the chat, already sent. Above each reply, "Finished" opens a list of steps: understood the message, checked with code, sent the reply. "Show steps" (the debug mode) keeps the steps open for each reply, and adds a line with the workflow, the collected data and the handover. `/demo#debug` opens the chat with the mode on. It shows only data that the system saved, never "the model's thoughts".
3. "Engineering notes": short stories from `docs/explanations/`, about 2 minutes each, with a link to the full page. The stories do not use the name of a real company.
   - How we test every answer
   - The model that answered after 5 minutes
   - The reply that a customer could get twice
   - One reply for many messages
4. Footer (the target of "About"): dark, with the product, who built it, a "Get in touch" button, link columns (Product, Engineering, Connect), and a line that says that this is a portfolio project.

## Steps
Each step is test-first, has its own PR and ends with a review gate. Each new flow step writes a log.

### Step 1: Store content and eval cases
- Write the policy, the workflows and the guardrails of the store. Add a seed file.
- Let the evals run for a chosen business. Keep the 21 solar cases. The judges accept only Portuguese today, and the format check knows only the solar field names.
- Write 14 store cases, critical and normal. In two of them, the customer writes in Portuguese.
- Change the handover rule in the code and in the prompt (decision 9). Today each reported problem goes to a person at once.
- Run the 21 solar cases again. Case 3 (burning smell) and case 4 (system stopped) must still hand over at once.
- **Review gate**: read the policy and the cases, and the results of the solar cases.

### Step 2: The page
- `web/` with Next.js: home page, full-page chat, steps of each reply, handover card.
- Build the content, states and flow from `docs/design/release-1-ui.html`. The look comes from decision 17.
- A message in the visitor's own words always gets the same reply. It says that this is a sample version, and shows the suggested questions below. It has no steps, because nothing was understood or checked.
- Each suggested question has one prepared reply. A second message gets the same reply as a message in the visitor's own words. Keep the sample code small, because step 3 replaces it.
- The visitor cannot reach the handover, the failed reply and the daily limit with sample replies. Tests cover them, and a page that exists only in development shows them for the review.
- Hide the engineering notes: the section, its link in the top menu and its footer column. Step 7 adds them with their pages.
- Use sample replies, clearly marked as samples. Keep the chat data behind one small interface, so that the web channel can replace them in step 3.
- Check a phone screen, the keyboard and a screen reader.
- **Review gate**: a person who does not know the project tests it without help.

### Step 3: Web channel
- Add a web provider next to Datafy. Choose the provider from `channels.provider`, in the inbound service and in the worker.
- Endpoints to start a conversation, send a message and read new messages. The page asks for new messages every second. A random session id gives access to one conversation only.
- Set the reply wait for each channel: 10 s for WhatsApp, 1 s for the web.
- The worker answers several conversations at the same time, with a limit.
- **Review gate**: a message goes from the endpoint to the saved reply.

### Step 4: Reply details
- Save with each reply: intent, workflow, handover flag, code corrections, model, fallback, time and tokens.
- An endpoint returns these details for the conversation of the session.
- **Review gate**: the saved details match the logs.

### Step 5: Free model and the full eval gate
- Add Groq as an assistant model, and choose the models with settings.
- Compare `gpt-oss-120b` and `qwen3.8-27b` on the store cases: passes, reply time and tokens.
- Remove the chosen model from the judge fallbacks, so that no model judges itself.
- Confirm the free limits in the Groq console, and turn on zero data retention.
- Run the full gate for solar and store: 5 runs for each case.
- Record conversations with the chosen model. They replace the samples on the page.
- **Review gate**: the comparison, the choice of the model, and the result of the full gate.

### Step 6: Limits and privacy
- Limit the messages for each visitor and day (first value: 20), the message length, and the total for each day. Add a bot check.
- Return a clear "limit reached" answer, so that the page can show the recorded conversations.
- Delete demo conversations after 24 hours.
- A notice next to the chat: do not write personal data, and how long the text is kept. It names each service that gets the text, including LangSmith if traces are on.
- **Review gate**: a test that passes the limit, and the text of the notice.

### Step 7: Stories and README
- Write the four stories. Check each fact against the code and the eval files.
- README: the first version exists since 2026-12-29. Add the link to the demo and the stories.
- Add a description and a link to the GitHub repo.
- Replace the name of the solar company in the public files with an invented one, unless the company agrees.
- **Review gate**: read everything as a recruiter, then as an engineering manager.

### Step 8: Deploy
- A demo deployment of the same code, with its own database, apart from customers.
- An uptime check on the page and on one test reply.
- **Review gate**: the full path works from a phone on a mobile network.

## Order
Changed on 2026-12-29: the page comes before the change of the store model. The steps follow in sequence. Two rules protect the page:
- Until step 3, each reply on the page is a sample and says so.
- The page is not shared as a live demo before step 5 is complete, because it has no value if the free model fails the cases.

## Done when
- A visitor gets a useful reply with one click.
- Each Eval Case of the store meets its level with the model of the demo.
- The page works when the free limit is reached.
- Every claim on the page is true and can be checked in the repo.

## Open questions
- Product name and domain. Check that no other company uses the name before the page is public.
