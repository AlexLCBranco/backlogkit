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

### BL-65 — Build runner: after a power cut, starting it again goes on where it stopped
**In short:** If the PC goes off in the middle of a run, the next start of the runner says "the last run was cut off", picks up the half-built batch in a new session with the work that was already there, and then builds the rest of the Run list.
**Batch:** O
**What:** from the owner 2026-12-17 ("power went off and thats glitching the runner we need a better system ... where the runner can just continue what he was doing"). The run was at gauntlet Batch R (5th of 14) when the power went. What the code does today after a hard stop (read in scripts/build-runner.ts, v of 2026-12-17):
- The per-repo lock (`.git/backlogkit-runner.lock`, made by `lock()`) is an empty file that is only removed when the run ends normally. After a power cut it stays in EVERY repo of the run list, so the next start says "another runner is building this repo right now" and nothing starts, forever, until the files are deleted by hand.
- RUNNER_STATUS.md keeps saying "Run: running" and "building" for a run that is gone.
- The folder of the batch that was being built is left with changes not committed (and maybe not on main), so it is refused.
Change:
1. Locks that know who made them. The per-repo lock holds the run's process id and the time the PC was started (like `runLock`, plus the boot time, because process ids start over after a restart). A lock whose process is gone, or that was made before the PC's last start, is removed and one line says so ("Removed a lock left by a run that was cut off: <repo>"). `runLock` gets the same boot-time check. An empty lock file of the old kind counts as left over.
2. Knowing a run was cut off. When a run of the run list starts and RUNNER_STATUS.md on main says "running" while no run is alive on this PC, that run was cut off. Before anything else the status is saved as "cut off" (new run state, with the time it was last updated), its "building" line becomes "cut off" and its "waiting" lines "not reached". The Run list box and the Runner page show it in plain words: "The last run was cut off at <time> (the PC went off or the runner was closed) while building <repo> Batch X. Start the runner to go on."
3. Going on. The new run reads the Run list as always (entries already in BUILT.md are skipped as "already built", as today). For the one batch that was cut off, and only for it:
   - its folder is NOT refused for having changes not committed or for not being on main, and main is not pulled into it before the session;
   - the session is a NEW session (never a resumed one: a transcript cut by a power loss can be broken) and is told, before the site's copy text for that batch: "The session that was building this batch was cut off (the PC went off). Its work may be half done in this folder. First look: git status, git log, the branch you are on. Items of this batch already in BUILT.md on main are done. Commits that are not pushed: check them and keep them. Changes that are not committed belong to one half-finished item: read them, run that item's tests, keep what is right, fix or redo what is not. Delete nothing you have not read. Then finish the batch and close it out as CLAUDE.md says."
   - the window, the summary and the status line say "continued after a cut-off".
   The runner itself still never commits, stashes or deletes anything in a repo.
4. If the status says the cut-off batch was X but the Run list no longer has X, nothing special happens: that folder is treated like any other (BL-64's rule) and the summary says why.
5. A run the owner closes by hand (closing the window) leaves the same traces as a power cut and is handled the same way.
**Not in this item:** starting the runner by itself when Windows starts. The owner still starts it (double-click or the Start button).
**Tests:** unit (fake folders in tests/build-runner.test.ts): a left-over empty lock, a lock with a dead process id, and a lock older than the boot time are each removed and the run starts; a lock of a live process still blocks; a status file saying "running" with no live run is saved as "cut off" first, with the building line "cut off"; the cut-off batch's dirty folder is built, with the cut-off text in front of the copy text, and no pull; another dirty folder in the same run is still skipped (BL-64); a cut-off batch that is no longer on the Run list gets no special treatment; entries built before the cut are "already built". Page tests: the Run list box and the Runner page show the cut-off sentence, and "continued after a cut-off" on the line.
**Estimate:** build ~45–70 min · suite ~5 min


## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min

