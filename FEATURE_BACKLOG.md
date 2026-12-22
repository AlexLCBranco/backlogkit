# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-74 — Backlog saves stop using up Vercel's deployments in every repo
**In short:** Nothing changes on screen: saving backlog items, ideas and reports to any repo no longer uses up one of Vercel's 100 deployments a day.
**Batch:** A

From the owner (Claude chat, 2026-12-22): he sends big backlog batches from chat and wants a chat's saves to cost as few deployments as possible. Measured that day: 18 of the last 24 hours' 45 deployments were backlog saves from chat (bettracker, gauntlet, calendarkit, statmuse-builder, rotationkit). BL-72 fixed this for backlogkit only (v1.67.1); this is the same fix everywhere else.

What to build: BL-72's setup, copied to every other repo of the owner's that has a Vercel project deploying from `main` (find them from Vercel, not from a list here; skip selfchat, dead and retired projects, and say which you skipped and why). In each: Vercel's automatic deployments off for `main` (`vercel.json` `git.deploymentEnabled`), a GitHub "deploy" check that asks for one deployment through a Deploy Hook (secret `VERCEL_DEPLOY_HOOK`) unless the push only changed that repo's list files (`FEATURE_BACKLOG.md`, `BUILT.md`, `IDEAS.md`, `REPORTS.md`, and any other list file that repo has), and "anything unclear deploys". Reuse `scripts/deploy.mjs` and `.github/workflows/deploy.yml` from this repo as the model.
- A list file may skip the deployment only if the repo's site does not need a build to show it. Check that in each repo; a list file that is built into the site still deploys.
- calendarkit last, and with care: two Vercel projects build it (calendarkit and hoops-calendar) and `scripts/ignore-build.mjs` decides which builds which branch. Keep those rules exactly. Its `ignoreCommand` skips builds, but Vercel counts a skipped build as a deployment (Vercel docs, "Ignored Build Step"), so today a list-only push there still costs 2. After this it costs 0, and a code push starts only the deployments that are really needed.
- If a Deploy Hook or the secret can't be created for a repo from the session, leave that repo unchanged and say so; never leave a repo with automatic deployments off and no working hook.
- excalidraw-slideshow's `CLAUDE.md` has no "one push per batch" rule: add the same text the other repos have.
- Report only, change nothing: for each repo with scheduled data pushes (calendarkit's schedule snapshot made 4 deployments on 2026-12-21, rotationkit's updates 2, one of them "nothing new"), how many deployments a day they make and whether any could be none.

Deployments this build may use: one push per repo for the change, then one list-only push per repo (the report line) as the live check. No other pushes.

Tests (automatic): in each repo, the unit test that a lists-only push needs no deployment and that any other push, an empty one and an unreadable one do; the repo's full local suite. Live, per repo, read from Vercel's deployment list: the change's push made exactly one deployment per project that needed it, and the list-only push after it made none.
**Estimate:** build ~60–90 min · suite ~10 min per repo

## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min
