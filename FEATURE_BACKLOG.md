# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-81 — Run list: take a whole repo off the list in one click
**In short:** The run list gets one chip per repo with its count, and one click on it takes all of that repo's batches off the list, with an undo.
**Batch:** A
**Why (owner, 2026-12-24, on a run list of 21 lines, 11 of them calendarkit, each with its own Remove):** "i should have the option of taking a repos batches from the runner list easier".
**Read in the code (Claude chat):** `src/RunListBox.tsx`: the list has "Add every batch that can be built", "Clear" (everything) and, per line, ▲ ▼ and Remove. Nothing works on one repo.
**What:**
1. Over the lines, one row of chips, one per repo on the list, in the list's order: "calendarkit 11 ✕ · bettracker 4 ✕ · gauntlet 3 ✕". The ✕ takes every line of that repo off in ONE save of `RUN_LIST.md`, never one save a line.
2. Right after it a line "calendarkit: 11 batches taken off · Undo" stays until the next change to the list; Undo puts them back where each one was.
3. A click on the chip's name (not the ✕) lights that repo's lines in the list, so he sees what would go.
4. In "Can be built, not in the list", the same per repo the other way: "Add all of calendarkit (3)".
5. One more button by "Clear", only when it has something to do: "Take off the 2 that can't be built" (lines that are built, gone from "Will be built next", or stopped), also one save.
6. The sentence "If you start the runner now it builds…" follows at once, as after any change. Whatever today's rule is for changing the list while the runner runs holds for these buttons too.

Claude chat's additions, not the owner's words: parts 4 and 5. Say so in the report.
**Tests:** unit on the run-list functions: taking a repo off keeps the others' order; Undo restores each line's place; the can't-be-built set. e2e: a list with three repos: ✕ on one, its lines are gone in one save and the count line is right; Undo brings them back; "Add all of …" adds only that repo's.
**Estimate:** build ~40 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min
