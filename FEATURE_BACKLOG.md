# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-78 — Waiting for the full check does not count against the runner's time limit, and BacklogKit says "waiting"
**In short:** A batch that is only standing in line for its final check is shown as "waiting for the full check (gauntlet has it)" instead of "building · over the guess", and that waiting time no longer gets it stopped at 180 minutes.
**Batch:** A

Same day as BL-77: the Runner bar said "building · 177 min so far · guess 28 min · over the guess by 149 min" for a 7-minute build, and the 180-minute stop then killed a session that had finished its work and was not pushed.

What to build:
- The runner reads the queue tickets and the lock (BL-77). Time a session's repo spends with a waiting ticket is taken off its clock: the 180-minute limit (`sessionTimeoutMinutes`) counts time not spent waiting. A second limit, `sessionWaitMinutes` (default 180), stops a session that has only waited that long, with its own words: "Stopped: waited 180 min for the full check (gauntlet had it for 95 of them)."
- The status the runner reports, and so the Runner page and the Run list box, has a third state next to building and stopped: "waiting for the full check · gauntlet has it · 34 min in line", in its own colour, with the build time so far beside it ("built for 9 min"). "Over the guess" compares build time only.
- A check that holds the lock longer than 30 min is named on the Runner page: "gauntlet's full check has been running 41 min".

Tests (automatic, stand-in claude and a temp queue folder): a session that waits 200 min and builds 10 is not stopped at 180; one that only waits is stopped at the wait limit with those words; the page shows the waiting state, who has the check and both times; "over the guess" ignores waiting time.
**Estimate:** build ~35–45 min · suite ~9 min

### BL-79 — A repo skipped for uncommitted changes is tried again at the end of the run
**In short:** If the runner skips a repo because you are working in its folder, it comes back to it once after everything else is built, since your own session has usually committed by then.
**Batch:** A

2026-12-23: all five gauntlet entries were skipped ("the folder has changes that are not committed") while one of the owner's own sessions was working in gauntlet; the run ended and nothing came back to them. BL-64 made the skip; this adds the second look.

What to build: after the last entry, each repo skipped for its folder (changes not committed, not on main) is checked once more, in list order. Ready now → its entries are built as usual and their lines say "Skipped at first · folder was ready at the end · built". Still not ready → the skip stands, with the files as today. Once only, like BL-75's "again"; "never retry" keeps its other meaning. The run list box's PC line (BL-58) says before a run, per repo: "gauntlet: changes not committed, the runner will skip it and look again at the end".

Tests (automatic, throwaway repos): a repo dirty at its turn and clean at the end is built at the end with that line; one still dirty stays skipped once, not twice; a repo skipped for another reason (no folder in the config) is not looked at again.
**Estimate:** build ~20–30 min · suite ~9 min

### BL-80 — A stopped batch says what is finished but not pushed
**In short:** When the runner stops a batch, its line tells you if the work is already committed on the PC and only the push is missing, with the one sentence to paste to finish it.
**Batch:** A

2026-12-23: "stopped (the session for Batch A (RK-46) ran longer than 180 min)" hid that RK-46 was committed (v0.28.0) and in BUILT.md, only not pushed; the owner had to ask in Claude chat.

What to build: when a session is stopped or ends without shipping, the runner compares the folder with `origin/main`: commits not pushed (their first lines, 5 at most), which of the batch's IDs are already in BUILT.md there, and whether files are changed and not committed. The batch's line in the window, in RUNNER_STATUS.md and on the site adds: "RK-46 is committed on this PC but not pushed (2 commits). To finish: open Claude Code in rotationkit and say 'RK-46 is committed locally but not pushed. Run the full check and push.'" The runner itself never pushes a repo's code.

Tests (automatic, throwaway repos, stand-in claude): stopped with 2 unpushed commits and the ID in BUILT.md → that line and sentence; stopped with nothing committed → no such line; stopped with uncommitted files → says so and names them (15 at most).
**Estimate:** build ~20–30 min · suite ~9 min

## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min
