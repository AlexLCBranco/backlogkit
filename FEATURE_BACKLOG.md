# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-90 — The "Start the runner" button stays on the page while the site thinks a run is going
**In short:** After a power cut the Start button is there right away, so you never have to open the folder on the PC to start the runner again.
**Batch:** A

From the owner on 2026-12-30: the power died in the middle of a run (batch 4 of 10, bettracker Batch F) and "the backlogkit buttons are gone"; his rule: "everything has to be done through backlogkit". Today the Run list box hides the button while the runner's last report says "running" (BL-62), and that report only counts as old after 25 min (`staleMinutes`: 2 saves + 5 min), so for up to 25 min after a power cut the site has no way to start the runner.

What to build: while the phase is "running", the Run list box and the Runner page keep the "Start the runner" button (same link type as BL-59, same condition: the PC check says the button is set up), smaller, after the running sentence, with the words "PC went off or the window was closed? Start it again. If a run is still going, nothing happens." This is safe: a second start says "A run is already going." and starts nothing (the run lock, BL-59), and a start after a cut-off goes on where it stopped (BL-65). Nothing else in the running sentence changes. In the "stale" and "cut off" phases the button shows as it does today.

Tests (automatic): phase running + button set up → the button and the words are there, in the Run list box and on the Runner page; phase running + button not set up → no button; the phases stale, cut off and ended are unchanged; the button's link is the BL-59 link.
**Estimate:** build ~15 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min
