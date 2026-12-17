# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-64 — Build runner: one folder with uncommitted changes no longer stops the whole run
**In short:** If one repo's folder on the PC has changes that are not committed, the runner skips only that repo's batches, builds all the others, and says which files are in the way.
**Batch:** O
**What:** from the owner 2026-12-17 ("runner failed", with the runner's window). Run list of 5: footykit L, calendarkit W, statmuse-builder A, statmuse-builder B, gauntlet R. Only statmuse-builder's folder had changes not committed, yet the run ended with "Nothing started" and all five lines "not reached", footykit, calendarkit and gauntlet included, although the PC check had just printed them "ready". Change:
- A folder that is not ready (changes not committed, not on main, anything else the PC check finds) stops only that repo's entries of the run list. Every other entry runs in its order. The summary line of a skipped entry says "skipped: <repo>: <reason>", never "not reached" for a repo that was fine.
- For "changes not committed", print the files (the `git status --porcelain` lines, at most 15, then "and N more"), in the window, in the summary, and in RUNNER_CHECK.md so the Run list box on the site shows them too. The owner must be able to see what is in the way without opening anything.
- The check still never commits, stashes or deletes anything by itself.
- The summary's last line says in plain words what to do for each skipped repo.
- If every entry is skipped, the wording stays "Nothing started".
**Tests:** unit (the existing fake-folders setup in tests/build-runner.test.ts): a run list of three repos with the middle one dirty builds the first and third and reports the middle one as skipped with its file names; two batches of the dirty repo are both skipped; more than 15 changed files prints 15 and the count; all dirty gives "Nothing started"; RUNNER_CHECK.md carries the file names.


## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min

