# Agent rules

## Git flow
- `master` holds released code. `dev` is the integration branch and the default branch.
- Work only from `dev`. Never commit directly to `master` or `dev`.
- Branch names:
  - `feature/<short-name>` for new work (branch from `dev`, PR into `dev`).
  - `release/<version>` to prepare a release (branch from `dev`, PR into `master`, then merge `master` back into `dev`).
  - `hotfix/<short-name>` for urgent fixes (branch from `master`, PR into `master`, then merge into `dev`).
- Steps of the implementation plan (`docs/system-design/implementation-plan.md`) use `feature/step-<n>-<name>`.
- Steps run in sequence. Each step branches from the previous step until it merges into `dev`. Its PR targets the previous step's branch, then `dev` after that branch merges.
- Work in a git worktree for each branch: `git worktree add ../worktrees/<name> -b <branch> <base>`. Use an absolute path.
- One PR = one step or one change. Do not merge a PR unless the user approves it.

## Graphite
- Graphite reviews the PRs and shows stacked PRs. Its trunk is `dev`.
- Install: `npm install -g @withgraphite/graphite-cli@stable`. Authenticate with the token from https://app.graphite.com/settings/cli. Never write the token in a file, a commit or a PR.
- Install the Graphite GitHub app on the repository so Graphite can review PRs.
- Stacked steps: `gt create` for each step, `gt submit --stack` to open the PRs, `gt modify` to change a step. Plain `git` and `gh` also work, and Graphite shows those PRs too.
- In a git worktree `gt track` failed with "untracked branch dev" (Graphite 1.8.7). Use `git` and `gh` there, or run `gt` from the main checkout.

## Commits and PRs
- Use Conventional Commits: `feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`.
- End commit messages with: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`
- End PR descriptions with: `🤖 Generated with [Claude Code](https://claude.com/claude-code)`
- Every PR commits its explanation page. Run `/explain` on the PR changes. Commit the HTML file in `docs/explanations/`. Refresh the viewer with `/explanation-viewer`, and commit `docs/explanations/index.html` too. The user reviews the PR with this page.

## Code and tests
- Run tests with `bun run test`. Do not use `bun test`.
- Database tests need Postgres: run `bun run db:up` first.
- Write tests first. Keep each step small enough to review.
- Check library docs with Context7 before you write code that uses a library.
- Never log or commit secrets. Provider tokens stay encrypted in Postgres.

## Database
- One database entity (table) for each schema file: `db/schema/<entity>.ts`. Export it from `db/schema/index.ts`. Shared column helpers go in `db/schema/columns.ts`.
- One migration for each file, and one change for each migration. A new table has its own migration (`create_<table>`). Do not put two tables in one migration.
- Generate migrations in dependency order, parent tables first. Add one entity to `db/schema/index.ts`, run `bun run db:generate`, then add the next one.
- Every table has `created_at` and `updated_at` (`timestamptz`, not null, default `now()`). Use the helpers in `db/schema/columns.ts`.
- A trigger keeps `updated_at` current. Put the `CREATE TRIGGER <table>_set_updated_at ... EXECUTE FUNCTION set_updated_at()` statement in the migration of the table.
- Never edit a migration that was merged. Add a new one.

## Comments
- Avoid comments. Use a name, a type or a small function instead.
- A comment says why a decision was made. It never says what the code does.
- Remove a comment that repeats the code.

## Language
- Answer the user in ASD-STE100 (Simplified Technical English).
