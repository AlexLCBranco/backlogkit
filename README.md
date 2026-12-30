# backlogkit

All of my projects in one place: what each one is, where it lives, and what is planned, built and in the ideas list.
See `FEATURE_BACKLOG.md` for what is being built.

## How it works

- `projects.json` (hand-edited, read live from `main`): description, live URL, status, devices per repo. `null` shows as a dash.
- `api/projects.ts` (Vercel function) reads GitHub on each visit (cached about a minute): every repo of AlexLCBranco and its
  `FEATURE_BACKLOG.md`, `BUILT.md` and `IDEAS.md`. Token: Vercel env var `GITHUB_TOKEN` (server side only).
- `api/versions.ts` (BL-82, the "Public vs private" page): the version each site of a two-site project is on, from the site's own
  `version.json`, kept 10 minutes. Which sites: the repos' `SITES.md`. `"twoSites": true` in `projects.json` marks a
  project that has two sites, also before its `SITES.md` is written.
  A line of `SITES.md` may end with its id, `- Live scores [id: slate-live]` (BL-88): the page puts it under the id's first
  word ("Slate"); a line without one goes under "Other".
- `api/move.ts` (BL-11): the owner's one-click moves (idea → Next on the Ideas page, Next → Now on the board), one commit
  each on the repo's default branch. Off unless both Vercel env vars are set: `GITHUB_WRITE_TOKEN` (fine-grained, all
  repos, Contents: read and write) and `OWNER_PASSWORD` (typed once under "Owner" in the top bar, kept in that browser).
- `lib/lists.mjs` is the one parser for the three lists (shared with the all-repos generator).
- `scripts/all-built.mjs` writes `ALL_BUILT.md` (every repo's built list, by day), `ALL_BACKLOG.md` (every repo's
  planned items, by repo) and `ALL_IDEAS.md` (every repo's ideas; the three are the snapshot "Added today" compares with, BL-41), daily and on demand from the `all-built` workflow. Secret `ALL_BUILT_TOKEN` (fine-grained,
  Contents: read) lets it read private repos too.
- `scripts/build-runner.cmd` (BL-52, BL-55, on the owner's PC): builds exactly the batches on the site's Run list
  (`RUN_LIST.md` on the `runner-state` branch, picked in "Will be built next"), in that order, each in a new headless Claude Code session. A
  batch that does not ship stops that repo's later entries; the usage limit stops everything. Repo folders go in
  `build-runner.config.json` (not committed; copy `build-runner.example.json`); their order decides nothing. Add
  `--dry-run` to only show what it would do, `--all` to build every buildable batch of every repo in the order the site
  shows (`--parallel`: repos side by side). It never builds backlogkit itself. Logs: `build-runner-logs/`.
  BL-71: `RUN_LIST.md`, `RUNNER_CHECK.md` and `RUNNER_STATUS.md` live on the `runner-state` branch (`lib/state-branch.mjs`), never on
  main: Vercel's Git deployments are off for it (`vercel.json`), so a save creates no deployment and uses none of the
  100 a day. It also runs no CI. Never merge that branch into main; the runner makes it again if it is missing.
  `"model"` / `"effort"` in the config (BL-54, e.g. `"claude-opus-5-5"`, `"medium"`) are checked before any session and passed to every session.
  BL-58: every run and `--dry-run` first checks the PC (each repo in the config and on the Run list: ready, or why not;
  the model) and saves it as `RUNNER_CHECK.md` to that branch (repo names and fixed reasons only, never a path; the
  only thing the runner pushes; a failed push is one line and the run goes on). The site shows it in the Run list box.
  `scripts\build-runner.cmd --check` only does that check and saves it: no build session, a few seconds (plus one tiny
  "say OK" model check when the config sets a model).
  BL-59: `scripts\build-runner.cmd --install-button` (once) registers the link type `backlogkit-runner:` for this
  Windows user only (HKCU, no admin rights) to run this repo's `build-runner.cmd`; nothing from the link is passed on
  (no `%1`), and nothing runs in the background. The check then tells the site, which shows a "Start the runner"
  button (the browser asks "Open?" each time; never tick "always allow"). `--remove-button` takes it out. Only one run
  at a time: a second start says "A run is already going." (a lock naming the run's process; a dead one is ignored).
- Deploying (BL-72): Vercel's automatic deployments are off for `main` too (`vercel.json`). The `deploy` workflow
  (`scripts/deploy.mjs`) starts one per push through a Deploy Hook (secret `VERCEL_DEPLOY_HOOK`; also under Vercel → Settings
  → Git), unless the push only changed list files. Red = not deployed. By hand: Actions → deploy → Run workflow; if that
  is broken, send a POST to the hook's URL (`vercel deploy-hooks list --project backlogkit`).
- `npm test` (unit, mocked GitHub), `npx playwright test` (built site, mocked API), `LIVE_URL=https://… npx playwright test` (live).
