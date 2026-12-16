# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-57 — The Run list box says in words what a double-click would build right now
**In short:** On top of the Run list one sentence says what the build runner would do if you started it now ("Nothing: the run list is empty", or "4 batches, starting with bettracker Batch H; 1 will be skipped"), and every batch that is not on the list says the runner will not build it.
**Batch:** A

From Claude chat, 2026-12-15. The owner asked "based on my current backlogkit items to be built next what will the runner build": the answer was nothing, because the run list was empty (no `RUN_LIST.md` on main), and the page did not say so. He took "Will be built next" for the runner's plan. Since BL-55 the runner builds only the run list.

- One sentence at the top of the Run list box, worked out with the same code the box already uses for each entry (`runEntryView`), so it can never disagree with the entries below it or with the runner:
  - empty list: "If you start the runner now it builds nothing: the run list is empty." With the owner unlocked, the "Add every batch that can be built" button sits right beside it (CLAUDE.md: a warning always comes with the button that fixes it).
  - otherwise: "If you start the runner now it builds N batches, starting with <first entry that will build>." plus, only when there are any, "K will be skipped" (already built, blocked, not in the plan any more, or backlogkit's own), each reason still shown on its entry as today.
  - every entry would be skipped: "If you start the runner now it builds nothing: every batch on the list is built or can't be built now."
- Under it, small and muted, the two things the site can't promise, in plain words: "A batch that does not ship stops that repo's later batches." and "BacklogKit can't see your PC: the runner starts nothing if a repo's folder is missing from its config or has changes that are not committed." (BL-58 replaces the second one with a real check.)
- In "Will be built next", a batch box that can be built and is not on the run list shows a short line next to its "Add to run list" button: "Not on the run list: the runner will not build it." Shown to everyone, not only the owner. A batch on the list keeps "On the run list ✓".
- BL-45 / BL-50 still hold: the batch boxes of "Will be built next" must be on screen at first load without scrolling. The sentence is one line and the muted line is one line; if the box gets taller than today's, make something else smaller, don't push the batches down.
- The sentence updates right after every add, remove, reorder and Clear, from the same answer the list updates from (no extra request).

Tests (automatic): unit tests of the sentence for an empty list, a list where all build, a mix (built, blocked, gone, backlogkit's own), and a list where nothing builds; e2e (mocked API): empty list shows the "builds nothing" sentence and the add-all button for the owner, adding a batch changes the sentence and removes that batch's "Not on the run list" line, a blocked entry is counted as skipped, and the batch boxes are still inside the first screen at the test's desktop size.
**Estimate:** build ~20–30 min · suite ~4 min

### BL-58 — BacklogKit shows whether the PC is ready for the runner
**In short:** The Run list box shows the runner's last check of your PC ("PC ready, checked today 21:40", or "Not ready: selfchat has no folder in the runner's config"), so you know before you double-click whether it will start at all.
**Batch:** B

From Claude chat, 2026-12-15 (the owner: "both"). The runner starts nothing when a repo on the run list has no folder in `build-runner.config.json`, or its folder does not exist, is not on `main`, or has changes that are not committed (`listProblems` / `folderProblem` in `scripts/build-runner.ts`). Today only the runner's window says so; the site and Claude chat can't see the PC.

- Every run and every `--dry-run` (run list mode and `--all`) ends its checks by saving the result to this repo on GitHub as `RUNNER_CHECK.md`: the time, and one line per repo in the config and per repo on the run list: ready, or the same plain sentence the runner prints. Also the model and effort from the config (BL-54), and whether they passed their check.
- This repo is public: write repo names and reasons only, never a folder path, a user name or anything else from the PC.
- This is a push by the runner (today it never pushes). Keep it to this one file, straight to `main`; if the push fails, say so in one line and go on, never stop a run for it. A commit that only changes `RUNNER_CHECK.md` must not redeploy the site or run CI (same rule as `RUN_LIST.md`: `vercel.json` ignoreCommand, `scripts/ignore-build.mjs`). If BL-56 (`RUNS.md`) is built too, the two files are separate and both are on that ignore list.
- `scripts/build-runner.cmd --check`: only does this check and saves it, starts no session, a few seconds. Say so in the .cmd's comment and in README.
- The site reads the file in the same /api/projects answer (no extra request) and shows one line in the Run list box, replacing BL-57's "BacklogKit can't see your PC" line:
  - "PC ready for every repo on the list · checked today 21:40"
  - "PC not ready: <repo>: <reason> · checked today 21:40" in the warning style, one line per repo with a problem.
  - a repo on the run list that the last check did not cover (added to the config or the list later): "<repo>: not checked yet. Run the check."
  - no file yet: "The PC has not been checked yet. Run `scripts\build-runner.cmd --check`, or just start a run."
- It always says when the check was made and that it is the last thing the runner reported, not a live view (CLAUDE.md: anything the site cannot know is said in plain words, never guessed). Older than 24 hours: the time turns into "checked 2 days ago", in the warning style.
- BL-45 / BL-50 hold here too: one line, the batch boxes stay on the first screen.

Tests (automatic): the runner writes the right lines for ready, no folder in the config, folder missing, not on main, uncommitted changes (throwaway repos, stand-in claude), never writes a path, `--check` starts no session, a failed push does not stop a run; a commit that only changes `RUNNER_CHECK.md` is ignored by the build; the site shows ready, not ready with the reason, "not checked yet" for a repo the check did not cover, the no-file text, and the old-check wording.
**Estimate:** build ~35–50 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min

