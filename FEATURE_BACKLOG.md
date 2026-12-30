# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

From the owner's batch of 2026-12-28, second message (Claude chat).

### BL-89 — The runner always says when the whole run should end
**In short:** The Runner page always shows an end time for the whole run, also when one batch has no time estimate.
**Batch:** C
**Why (owner, 2026-12-28, picture of the Runner page: "3 of 17 batches done · about 21%", then "No guess: selfchat Batch A has no time estimate."):** "i need a estimate end time for the whole runner session in here".
**What:**
1. Where: `src/runProgress.ts` and `src/RunnerPage.tsx`. Today one batch with no estimate replaces the whole line with "No guess: …".
2. New line, always there while a run is going, in large type right under the bar: "Should end around 04:40 · about 6 h 10 min left (a guess)". It adds the guesses of the batch being built (what is left of it by the clock) and of every waiting batch, plus the full-check waits already seen in this run, averaged, per waiting batch.
3. A batch with no estimate is counted with the average of what that repo's batches really took in `BUILT.md` (the "took N min" numbers, last 10). The line then ends with "counting selfchat Batch A as 45 min, its repo's usual". A repo with no measured batch at all: the line says "at least" in front and ends with "not counting selfchat Batch A: no time known".
4. A batch building past its guess moves the end time with the clock, never back.
5. When the run is over the same place says "Ended 04:52 · took 7 h 02 min (the first guess was 6 h 30)".
**Tests:** unit: every case above from fixtures (all guessed; one missing with repo history; one missing without; a batch over its guess; ended). e2e: the line is on the Runner page while a run is going.
**Estimate:** build ~45 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min
