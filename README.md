# backlogkit

All of my projects in one place: what each one is, where it lives, and what is planned, built and in the ideas list.
See `FEATURE_BACKLOG.md` for what is being built.

## How it works

- `projects.json` (hand-edited, read live from `main`): description, live URL, status, devices per repo. `null` shows as a dash.
- `api/projects.ts` (Vercel function) reads GitHub on each visit (cached about a minute): every repo of AlexLCBranco and its
  `FEATURE_BACKLOG.md`, `BUILT.md` and `IDEAS.md`. Token: Vercel env var `GITHUB_TOKEN` (server side only).
- `api/move.ts` (BL-11): the owner's one-click moves (idea → Next on the Ideas page, Next → Now on the board), one commit
  each on the repo's default branch. Off unless both Vercel env vars are set: `GITHUB_WRITE_TOKEN` (fine-grained, all
  repos, Contents: read and write) and `OWNER_PASSWORD` (typed once under "Owner" in the top bar, kept in that browser).
- `lib/lists.mjs` is the one parser for the three lists (shared with the all-repos generator).
- `scripts/all-built.mjs` writes `ALL_BUILT.md` (every repo's built list, by day), `ALL_BACKLOG.md` (every repo's
  planned items, by repo) and `ALL_IDEAS.md` (every repo's ideas; the three are the snapshot "Added today" compares with, BL-41), daily and on demand from the `all-built` workflow. Secret `ALL_BUILT_TOKEN` (fine-grained,
  Contents: read) lets it read private repos too.
- `scripts/build-runner.cmd` (BL-52, on the owner's PC): builds each repo's top batch in a new headless Claude Code
  session, then the next one, until nothing buildable is left, a session does not ship its batch, or the usage limit is
  reached. Repo folders go in `build-runner.config.json` (not committed; copy `build-runner.example.json`). Add
  `--dry-run` to only show what it would build, `--parallel` to run the repos side by side. Logs: `build-runner-logs/`.
  `"model"` / `"effort"` in the config (BL-54, e.g. `"claude-opus-5-5"`, `"medium"`) are checked before any session and passed to every session.
- `npm test` (unit, mocked GitHub), `npx playwright test` (built site, mocked API), `LIVE_URL=https://… npx playwright test` (live).
