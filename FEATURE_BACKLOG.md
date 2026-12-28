# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-84 — A runner session never asks about a blocked item in its batch
**In short:** When part of a batch is blocked, the session builds the rest and says so in its report, without stopping to ask.
**Batch:** A
**Why (owner, 2026-12-28, same picture and question as BL-83):** gauntlet Batch H was picked as GT-143; the backlog also has GT-144 in Batch H, blocked. The session saw both lists agreed on what could be built (only GT-143) and still asked "Should I build GT-143 now and leave…", 1 min, nothing built, and gauntlet Batch I (GT-145) was never reached.
**What:**
1. The runner's message to a session says it in so many words: the IDs named are the whole job; items of the same batch with a `Blocked:` line are left out on purpose and are not a difference; nobody will answer a question, so never end on one.
2. If the session still finds a real difference (a named ID is not under Ready on main, or is blocked), it builds the named items that are buildable, leaves the others, and lists what it left and why at the end of its report. It builds nothing only when none of the named items is buildable.
3. The runner keeps that list in the batch's line of `RUNNER_STATUS.md` (`[left out: GT-144, blocked]`) and counts the batch as built, not stopped, when at least one named item shipped. A repo's later batches are then still reached.
4. Same wording added to the "Batches" section of CLAUDE.md, marked as the runner's case, and copied to every repo with the usual copy check.
**Tests (automatic, stand-in claude, throwaway repos):** the message contains the three statements; batch with one buildable and one blocked item → built, status line has `left out`, the repo's next batch starts; batch whose only named item is blocked → not built, reason shown, run goes on to the next repo's batch.
**Estimate:** build ~35 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min
