# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-83 — The runner names a batch's items as they are now, not as they were when it was picked
**In short:** A batch on the Run list that gained an item later is built whole, and no longer stops the run with a question.
**Batch:** A
**Why (owner, 2026-12-28, picture of the Run list: "bettracker · Batch Q · BT-278 — This batch stopped · the runner went on to the next one" and "gauntlet · Batch H · GT-143 — This batch stopped · the run ended here"):** "why did these 2 batches stop". What happened (RUNNER_STATUS.md, run of 2026-12-28 00:12Z): `RUN_LIST.md` said `bettracker Batch Q: BT-278`, but bettracker's backlog had BT-278 and BT-279 under Ready with `**Batch:** Q`. The session did what BL-36's sentence tells it ("if you read different items on main, build nothing and tell me the difference"), nobody was there to answer, 0 min, nothing built. The IDs on a Run list line are a copy made when the batch was picked; they go out of date when an item is added to that batch from Claude chat. Owner's rule of 2026-12-22: the runner must not stop for questions.
**What:**
1. When the runner is about to start a batch, it reads that repo's `FEATURE_BACKLOG.md` on main as it is at that moment and takes the batch's items from there: every item under Ready with that batch letter that has no `Blocked:` line. Those IDs go in the message to the session, not the IDs written on the Run list line.
2. The Run list line stays the pick of a batch (repo + letter). The site shows the batch's items as the backlog has them now, and rewrites the line's IDs in `RUN_LIST.md` on the next save, so the file and the page never show an old set.
3. `RUNNER_STATUS.md` says when the set changed since it was picked, in the batch's line: `[items now: BT-278, BT-279 · picked as: BT-278]`. The Runner page shows it in plain words ("BT-279 was added to this batch after you picked it").
4. A batch that has no buildable item left at that moment (all built, moved or blocked) is skipped with that reason and the run goes on; it is not a stop.
5. The copy buttons for a person (BL-36) keep their sentence as it is.
**Tests (automatic, stand-in claude, throwaway repos):** a batch picked with one item that has two on main at start → the message names both and both are built; an item removed from the batch after the pick → not named; batch with nothing buildable → skipped, next batch starts; status line carries the "items now / picked as" note only when they differ; the site rewrites the line's IDs on save.
**Estimate:** build ~45 min · suite ~5 min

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
