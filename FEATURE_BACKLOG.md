# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-85 — A stopped label says it is from the last run and that the batch will be tried again
**In short:** A batch that stopped in the last run reads "Stopped in the last run (today 02:15) · the runner will try it again", so an old stop no longer looks like a problem that is still there.
**Batch:** A
**Why (owner, 2026-12-28, picture of the Run list after BL-83 and BL-84 went live: "bettracker · Batch Q · BT-278 — This batch stopped · the runner went on to the next one", "gauntlet · Batch H · GT-143 — This batch stopped · the run ended here", next to "If you start the runner now it builds 6 batches, starting with bettracker Batch Q"):** "its live so why is backlogkit still showing this". The labels were right, they came from the run that ended at 05:15Z, before the fixes; but nothing on the line says they are about a past run, or that the next run tries the batch again.
**What:**
1. In the Run list box and on the Runner page, when the run in `RUNNER_STATUS.md` has ended and a stopped batch is still on the Run list, its label starts with when: `Stopped in the last run (today 02:15)` (the run's `Ended` time in the owner's time zone; "yesterday 02:15", then the date for older).
2. It ends with what happens next, from what the site already knows: `· the runner will try it again` when a start now would build it; the present "Waiting on your answer:" text when the item asks the owner something; `· stuck, it will be skipped` when every item of the batch is blocked.
3. What the label says today (the runner went on / the run ended here) moves into the fold with the session's last words, as its first line.
4. While a run is going, labels of that run stay as they are today.
5. The colour of a stopped batch that will simply be tried again is the plain grey of a note, not the orange of a warning; orange stays for one that waits on the owner.
**Tests (automatic):** unit: the three endings, from a status file plus lists; today / yesterday / older date; a run still going keeps today's text. Playwright (local): the Run list box and the Runner page show the new label and the old sentence inside the fold.
**Estimate:** build ~25 min · suite ~7 min

## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min
