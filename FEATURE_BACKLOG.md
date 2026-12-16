# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-60 — Private site and public site, side by side, for every project
**In short:** Each project's card says whether it has one site or two (your private one and the one for everyone), with both links and a plain list of what only your private one has.
**Batch:** A
From the owner, 2026-12-15: "just make it clear the distincitions between the personal and public versions if both exist on backlogkit". Words used everywhere: "Private" (the owner's own copy) and "Public" (the copy for everyone), as calendarkit's `GO_PUBLIC.md` does.
- Source: each repo's `SITES.md` on `main` (rotationkit writes the first one in RK-40; format: line 1 `Private: <url or "not live yet">`, line 2 `Public: <url or "not live yet">`, then `## Only on the private site` and `## Only on the public site`, each a list of `- ` lines). A repo with no `SITES.md` shows "One site" and its `projects.json` link, as today. Read it with the same fetch that reads the other list files (no extra request per page view beyond what the lists already cost; Vercel budget).
- Project card: two labelled links, "Private ↗" and "Public ↗" ("not live yet" shows as grey text, not a link), and a fold "What only the private one has (N)" listing the lines; the same for public-only when it is not "nothing".
- Planned and built items: a spec's `**Sites:** both | private only | public only` line shows as a small chip on the item's card ("Private only", "Public only"; "both" shows no chip). An item with no such line in a repo that HAS a `SITES.md` gets a "Sites?" chip, because there the rule is that every spec says it.
- Going public page: each project's box links to this private / public list.
- A `SITES.md` that does not follow the format shows "(SITES.md could not be read: line N)" on the card, never a guess.
**Tests (automatic):** parser: a full file, "not live yet", "- nothing", a broken line; the card for a repo with and without the file; the three chips; the Going public link.
**Estimate:** build ~30–45 min · suite ~5 min

### BL-61 — Run list: what is left out, and what it will unlock
**In short:** Under the Run list you see every batch that is ready but not in the list, and every stuck item that will come unstuck because the list builds the thing it waits for.
**Batch:** B
From the owner, 2026-12-15 (screenshot: Run list (10), bettracker Batch L down to gauntlet Batch P; "Add every batch that can be built" greyed out): "i gotta have the option of seeing which ready to be built items aint here and if there will be unlocked items that are gonna be unlocked cause the thing that locks them will be built".
Two folds inside the Run list box (`RunListBox.tsx`), under the list, each closed by default with its count in the title, and remembered open or closed in this browser:
- "Ready, not in the list (N)": every batch under Ready in any repo that has at least one item that is not blocked and that is not a line of the Run list. One line per batch, in the Run list's own wording (`rotationkit · Batch K · RK-37, RK-38, RK-39`), with an "Add" button (owner unlocked) that puts it at the bottom of the list, saved at once, with Undo. N = 0: "Every batch that can be built is in the list." The greyed "Add every batch that can be built" button gets a tooltip that says why it is grey.
- "Will come unstuck (N)": every item whose `Blocked:` line waits only for other items (no "?") and whose every waited-for ID is either already in `BUILT.md` or is in a batch of the Run list. One line per item: `rotationkit RK-42 · waits for RK-37 · built by line 3 of this list`. If its own batch is in the list ABOVE the batch that unlocks it, the line turns into a warning with the button that fixes it: "It is built before the thing it waits for. Move rotationkit Batch M below Batch K" (one click, Undo). If its own batch is not in the list, the line says so and has the same "Add" button (added right below the batch that unlocks it).
- An item that waits for something NOT in the list and not built is not shown here; a third quiet line under the fold counts them: "3 more stuck items wait for things that are not in this list" and opens the Stuck section.
- An item that asks the owner a question ("?") never counts as coming unstuck, whatever the list builds.
- The data comes from what the page has already loaded (the lists and `RUN_LIST.md`); no new requests. Works for a visitor who is not the owner: the folds show, the buttons do not.
**Tests (automatic):** unit, with made-up lists: a ready batch not in the list is listed, one in the list is not, a fully blocked batch is not; an item waiting for an ID in the list is listed with the right line number; waiting for two IDs, one outside the list → not listed, counted in the "more stuck" line; a "?" item never listed; the built-before-its-blocker warning and its fix. e2e: Add moves a batch from the fold into the list without a reload and Undo puts it back; both folds remember open / closed.
**Estimate:** build ~35–50 min · suite ~5 min

### BL-62 — The Run list says when the runner is working, and on what
**In short:** While the build runner is going, the Run list box says so in big plain words: which batch it is on, how many are done, and when it last reported; each line of the list gets a mark for built, building now, stopped or waiting.
**Batch:** B
From the owner, 2026-12-16 (screenshot of the Run list box a few minutes after he started the runner: it still read "If you start the runner now it builds 11 batches" and "This page can't see whether the runner is running"): "shouldnt it say builder running".
The site cannot watch the PC, so the runner tells it, the same way it already saves `RUNNER_CHECK.md` (BL-58):
- The runner writes `RUNNER_STATUS.md` in this repo and pushes it straight to main at four moments only: when a run starts, when a batch's session starts, when a batch ends (built with its version / stopped with the session's last line / skipped and why), and when the run ends. Repo names, batch letters, IDs, versions, times and fixed words only: never a folder path or anything else from the PC. A failed push is one line in the window and the run goes on. A commit that only changes this file does not redeploy the site or run CI (same rule as `RUNNER_CHECK.md`).
- The box, while the newest status is "running": the "If you start the runner now…" sentence and the Start button are replaced by "The runner is working: batch 3 of 11 · footykit Batch J · started 00:31. Last report 00:31." Each list line shows one mark: ✓ built (with the version), ▶ building now, ■ stopped (hover: the session's last line), – skipped (why), nothing = waiting. Remove and the arrows are off for the line being built and the ones already done.
- Honest about what it knows: the text is always "last report <time>", never "live". If the last report is "running" and older than the config's `sessionTimeoutMinutes` plus 10 minutes, the box says "No word from the runner since 00:31. It may have been closed. If its window is gone, start it again." and the Start button comes back.
- When the run has ended: "Last run ended 02:10: 9 built, 1 stopped (calendarkit Batch K), 1 not reached." stays until the next run starts or the owner presses "Hide".
- The page asks for news on its own while the status is "running": one small request a minute at most (it is the request the page already makes for the lists; no new endpoint), and it stops asking when the tab is hidden. Say in the report how many requests an hour this adds (Vercel budget).
- The stale orange "PC not ready" lines must go as soon as a newer `RUNNER_CHECK.md` says ready: on 2026-12-16 the box still showed "checked today 00:01 … not ready" at 00:12 although the file on GitHub was checked 00:08 with every repo ready. Find out whether that was only the one-minute cache or a real fault, fix it if it is one, and say which in the report.
- BL-56 (Held: the last run's full report, `RUNS.md`) is a different, bigger thing and stays Held; do not build it here.
**Tests (automatic):** runner with a stand-in claude and throwaway repos: the four writes happen with the right lines, no path ever appears in the file, a failed push does not stop the run. Site: the box for running / stale running / ended / no file; the per-line marks; buttons off for built and building lines; polling stops when the tab is hidden; a newer ready check removes the "not ready" lines.
**Estimate:** build ~45–60 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min

