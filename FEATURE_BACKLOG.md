# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-63 — A Runner page with progress bars and percentages
**In short:** A new "Runner" tab shows the build runner's run as one big bar with a percentage, a smaller bar for the batch being built, and a guess of when the run ends.
**Batch:** A

Why: the owner, 2026-12-17: "can u make the status more clear with like a complete bar with percentages and stuff on like a new tab or something". Today the run shows only as one sentence and small marks in the Run list box (BL-62), so he asks Claude chat for the status instead.

What the page can and cannot know (say this on the page, in plain words): the runner reports only when a batch starts and when it ends. So between two reports the bars move by the clock and by the guessed times, never by what the session is really doing. Every number that is a guess is labelled "about" or "a guess".

What changes
1. The runner writes more into `RUNNER_STATUS.md` (same four moments as today, no extra pushes):
   - for every line, the guessed minutes of that batch, read when the run starts: the sum of its items' `**Estimate:**` build minutes plus the suite minutes once (a range counts as its middle). An item with no readable estimate makes the batch's guess "none".
   - for every finished line (built, stopped, skipped), the minutes its session really took.
   - Names, IDs, versions, times and minutes only, as today. An old file without these numbers must still be read (the bars then fall back as in 4).
2. A new page `#/run`, with a Where tab "Runner" right after "Home". The Run list box keeps its sentence and gets a link "See the bars ›" to it. Update `NAV_PATTERN.md`'s line about backlogkit's extra tabs.
3. On the page, top to bottom:
   - One line saying what is going on, reusing BL-62's three states and words (working / no word since / last run ended), with "Last report HH:MM".
   - The whole-run bar, full width: "3 of 5 batches done · about 68%". Finished batches fill their share for sure; the batch being built fills by clock time against its guess, and never past 95% of its share until the runner reports it done.
   - "About N min left · should end around HH:MM (a guess)". Not shown when any waiting batch has no guess; then it says "No guess: <batch> has no time estimate".
   - One row per batch, in run order: mark (same marks as BL-62), "calendarkit Batch S · CK-101", its own small bar, and its words: "built v1.156.0 · took 37 min (guess was 45)", "building · 74 min so far · guess 60 min · over the guess", "waiting · guess 40 min", "stopped" / "skipped" / "not reached" with the reason BL-62 already shows on hover written out in full.
   - A batch that runs past its guess: its bar stays at 95% and turns to the warning colour with the words "over the guess by N min". It is not an error.
   - Run ended: the whole-run bar is 100% only when every batch was built or skipped; otherwise it stops where it stopped and names the batch.
   - No run ever reported: "The runner has not run yet." and the Start button the Run list box already has.
4. Fallback when the status file has no minutes (an old file): the whole-run bar counts batches only ("3 of 5 batches done · 60%"), no clock-driven movement, no end-time guess.
5. While the phase is "running" the page asks for news at BL-62's pace (one `/api/projects` request per minute, no more) and moves the clock-driven parts on its own in between. No new API route. Phone width: the rows stack, the bars stay full width.

Tests (automatic)
- Unit: the percentage and minutes-left maths (finished only; one building under, at and over its guess; a batch with no guess; an ended run with a stopped batch; an old file without minutes); the runner writes the guess and the real minutes for built, stopped and skipped (stand-in claude, throwaway repos); an old status file still parses.
- e2e (local build, fixed clock): the tab opens the page; bar text and widths for a running, a stale and an ended run; the "over the guess" state; the no-run state; the Run list box's link; phone width has no sideways scroll; at most one request per minute while running.
**Estimate:** build ~40–60 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min

