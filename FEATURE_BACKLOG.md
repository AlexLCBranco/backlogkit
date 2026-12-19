# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-73 — Run list: an "i" button opens a batch's items, and the box covers no other line
**In short:** Each line of the Run list (and of the Runner page) gets a small "i" button that opens what its items are, in a box that pushes the lines below down instead of lying on top of them; hovering no longer opens anything.
**Batch:** A
Owner, 2026-12-19, on the Run list: "maybe the i button makes more sense than hover and not placing the pop up over the other items maybe if u find a way". Today `ItemsHover` (BL-68/BL-69) opens on hover and draws its box on the page's body under the line, so it covers the next lines.
- Replace it in both places it is used (src/RunListBox.tsx, src/RunnerPage.tsx): the line's text is plain text again, and an "i" button sits right after it (before the status text), with the accessible name "What is in this batch".
- A click opens the same content (itemInfo.ts) as a panel inside the list, directly under its line, full width of the line: the lines below move down, nothing is covered. One panel open at a time; a second click, Escape or opening another closes it. Hover does nothing. Keyboard: Enter/Space on the button; focus stays on the button.
- Dragging or moving a line with ▲▼ closes the panel. The open panel survives the page's own data refresh.
- Remove the fixed-place box code and CSS that nothing uses any more.
**Tests:** e2e: hovering a line opens nothing; the "i" opens the panel under its line and the next line's top is below the panel's bottom (no overlap); opening another closes the first; Escape closes; the same on the Runner page. Unit tests of itemInfo stay as they are.
**Estimate:** build ~20 min · suite ~8 min

## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min
