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

## Language
- Answer the user in ASD-STE100 (Simplified Technical English).
