# Agent rules

## Folders
- `api/`: the API and the worker. Railway builds this folder. Run its commands there.
- `web/`: the product page and the demo chat. Vercel builds this folder. Run its commands there.
- `docs/`, `CONTEXT.md` and this file are for the full project.
- Paths such as `db/`, `evals/`, `services/`, `src/` and `tests/` in these rules are in `api/`.

## Git flow
- `master` holds released code. `dev` is the integration branch and the default branch.
- Work only from `dev`. Never commit directly to `master` or `dev`.
- Branch names:
  - `feature/<short-name>` for new work (branch from `dev`, PR into `dev`).
  - `release/<version>` to prepare a release (branch from `dev`, PR into `master`, then merge `master` back into `dev`).
  - `hotfix/<short-name>` for urgent fixes (branch from `master`, PR into `master`, then merge into `dev`).
- Steps of the implementation plan (`docs/system-design/implementation-plan.md`) use `feature/step-<n>-<name>`.
- Steps run in sequence. Each step branches from the previous step until it merges into `dev`. Its PR targets the previous step's branch, then `dev` after that branch merges.
- For one task, work in the current repo folder: `git switch -c <branch> <base>`. Do not create a worktree.
- Use git worktrees only for multiple tasks in parallel, one for each branch: `git worktree add worktrees/<name> -b <branch> <base>`, from the root of the repo.
- One PR = one step or one change. Do not merge a PR unless the user approves it.

## Commits and PRs
- Use Conventional Commits: `feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`.
- End commit messages with: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`
- End PR descriptions with: `🤖 Generated with [Claude Code](https://claude.com/claude-code)`
- Every PR commits its explanation page. Run `/explain` on the PR changes. Commit the HTML file in `docs/explanations/`. Refresh the viewer with `/explanation-viewer`, and commit `docs/explanations/index.html` too. The user reviews the PR with this page.

## Code and tests
- Run tests with `bun run test`. Do not use `bun test`.
- Database tests need Postgres: run `bun run db:up` first.
- The page is its own package in `web/`. Run `bun run test`, `bun run typecheck` and `bun run dev` there. Copy `web/.env.example` to `web/.env.local` for the contact links.
- `/demo/states` in `bun run dev` shows the chat states that sample replies cannot reach. It does not exist in production.
- Run `bun run eval` before a PR that changes the prompt, the model or the model SDK. See `evals/cases.md`.
- After every run of the evals, with Jev or with an LLM judge, always update the eval docs in the same change: the results in `docs/explanations/evals.html` (`bun run eval:export`, `bun run eval:show`, then `/explanation-viewer`), and `evals/cases.md` when a case, a scorer or a judge changed. The results must say which model judged each reply.
- Write tests first. Keep each step small enough to review.
- Always move the helper functions of a test file into their own file (`tests/<name>.utils.ts`). The main test file keeps only `describe`, `it` and setup, so it stays short and easy to read.
- Build test data with the factories in `tests/factories/`: one factory for each table, with `build<Entity>` (plain values) and `create<Entity>` (inserts the row). Do not write row values by hand in a test.
- Check library docs with Context7 before you write code that uses a library.
- Log every step and sub-step of a flow, and why a step was skipped, rejected or retried, so that one flow can be traced from the logs alone.
- Never log or commit secrets. Provider tokens stay encrypted in Postgres.

## Database
- One database entity (table) for each schema file: `db/schema/<entity>.ts`. Export it from `db/schema/index.ts`. Shared column helpers go in `db/schema/columns.ts`.
- One migration for each file, and one change for each migration. A new table has its own migration (`create_<table>`). Do not put two tables in one migration.
- Generate migrations in dependency order, parent tables first. Add one entity to `db/schema/index.ts`, run `bun run db:generate`, then add the next one.
- Every table has `created_at` and `updated_at` (`timestamptz`, not null, default `now()`). Use the helpers in `db/schema/columns.ts`.
- A trigger keeps `updated_at` current. Put the `CREATE TRIGGER <table>_set_updated_at ... EXECUTE FUNCTION set_updated_at()` statement in the migration of the table.
- Never edit a migration that was merged. Add a new one.
- Always update `db/erd.mermaid` in the same change when you change the database (a table, column, type, enum, key, index or relation).

## Layers
- Controller (`src/index.ts`): parse and validate the request, call one service, build the response. No business logic. No counting or looping over events.
- Service (`services/`): business logic, for example the processing of inbound events and the count of saved ones. A service never runs a query. It calls repositories.
- Repository (`db/repositories/`): the only layer that talks to the database through the ORM. Raw queries and ORM calls (`select`, `insert`, `update`, `transaction` queries) live here and nowhere else.
- Services and repositories are classes. Pass their dependencies to the constructor. A service gets a `UnitOfWork` when it needs a transaction.
- Test factories (`tests/factories/`) may use the ORM directly, because they only prepare data.

## Comments
- Avoid comments. Use a name, a type or a small function instead.
- A comment says why a decision was made. It never says what the code does.
- Remove a comment that repeats the code.

## Language
- Answer the user in ASD-STE100 (Simplified Technical English).
