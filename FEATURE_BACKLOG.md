# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-71 — The build runner's status saves stop using up Vercel's deployments
**In short:** Nothing changes on screen: the runner keeps saving its status and the site keeps showing it, but those saves no longer count against Vercel's 100 deployments a day, so your other sites can deploy again.
**Batch:** B
Owner, 2026-12-18: Hoop Rotations' data was fixed on GitHub but the live site stayed on the old copy; Vercel answered "Deployment rate limited — retry in 24 hours". Asked to have the fix written here ("yeah do that").

What was checked on Vercel on 2026-12-18 (team deployments list, last 24 hours): 114 deployments, the Hobby plan allows 100 a day across all projects. 78 were backlogkit; 61 of those were commits "Runner status (build runner on the PC)" (53 Canceled, 8 Ready), 2 "Runner check", 1 "Run list". The Canceled ones are BL-55's ignored build step doing its job (`scripts/ignore-build.mjs`): the build is skipped, but Vercel still creates the deployment and counts it. So every save of `RUN_LIST.md`, `RUNNER_CHECK.md` or `RUNNER_STATUS.md` to `main` costs one of the 100, and a long run (a save every 10 to 20 min) takes most of the day's allowance by itself.

What must be true after this item: a save of any of the three live files creates no deployment at all on Vercel (not a canceled one: none). The site still reads the three files live and shows the same things as today.

Suggested way (check it before building on it; if it does not hold, stop and say so, do not swap in another way silently): keep the three live files on their own branch (for example `runner-state`) instead of `main`; the runner and the site's save write there and `/api` reads them from there (`lib/github.mjs` already takes a `ref`); turn Vercel's Git deployments off for that branch in `vercel.json` (`git.deploymentEnabled`, per branch). Move today's three files there once, so nothing on screen goes blank, and remove them from `main`. The runner on the PC needs the new code before its next run: say so in the report.
Also look at why 8 "Runner status" commits were built (Ready) instead of skipped, and say what it was in the report.

**Tests:** unit: the runner's and the site's saves of the three files go to the state branch and never to `main`; the reads come from it; a missing branch or file reads as "no file" as today. The existing Run list box and Runner page tests still pass. Cannot be automated (one check by the owner or in Claude chat, after the first real run): Vercel's Deployments list shows no new backlogkit entry for a status save.
**Estimate:** build ~45–60 min · suite ~5 min

### BL-70 — Answer box: Enter sends, and the button says "Send"
**In short:** In "Your turn", pressing Enter in an answer box sends the answer, and the button is called "Send" instead of "Save".
**Batch:** A
Owner, 2026-12-18 (screenshot of an "Answer these" item with "yes" typed and the buttons Save and Cancel): "pressing enter here should auto hit send yeah also change save to send it makes more sense".
Enter in the answer box does what the button does; Shift+Enter makes a new line; Enter on an empty box shows "Type an answer first." as the button does; while it is sending, a second Enter does nothing. The button's word becomes "Send" everywhere this form is used (Answer and Unstick). Esc still cancels if it does today.
**Tests:** e2e: Enter sends once; Shift+Enter adds a line; empty Enter shows the message; the button reads "Send".

## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min
