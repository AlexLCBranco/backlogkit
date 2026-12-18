# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-68 — Run list: hover a line to see what its items are
**In short:** Resting the mouse on a Run list line shows a small box with each item of that batch: its ID, its title and its one plain sentence.
**Batch:** S

From the owner, 2026-12-18 (with a screenshot of the Run list: "1. gauntlet · Batch R · GT-66 ▶ building now", "2. bettracker · Batch A · BT-115, BT-116" …): "i want hover on these items to show what their description". Today a line shows only repo, batch letter and IDs, so he can't tell what a batch is without leaving the box.

What to build (`src/RunListBox.tsx`, the Run list lines):
- Hovering the text of a line (repo · Batch X · IDs) shows a box right by the line with one entry per item of that batch, in build order: `BT-115 — <title>` and under it that item's `**In short:**` sentence, both read from that repo's `FEATURE_BACKLOG.md` as the site already loads it. No extra request to GitHub or Vercel for this.
- Every line has it: waiting lines, the "building now" line, and lines marked built, stopped or skipped.
- An item with no `**In short:**` line shows its title and a dash. An ID that is no longer in that repo's backlog shows `<ID> — built already` when it is in that repo's `BUILT.md` (with its title from there), else `<ID> — not in the plan any more`. Never invent text.
- The box is the site's own (not the browser's `title` tooltip, which is slow and cuts long text): it opens at once, stays inside the window, closes when the mouse leaves, and also opens when the line gets keyboard focus. The arrows and Remove keep their own hover hints and do not open it.
- Nothing else about the line changes: same height, the top batch box still fits on a 1366×768 screen with a full Run list.

Tests (automatic): hover a line → the box lists every ID of the batch with title and In short; an item without In short shows a dash; a shipped ID shows "built already", an unknown one "not in the plan any more"; the building-now line shows it too; hovering Remove or an arrow does not open it; leaving closes it; the box stays inside a 1366×768 window on the last line; no new network request on hover.
**Estimate:** build ~15–25 min · suite ~5 min

### BL-69 — Runner page: hover a line to see what its items are
**In short:** On the Runner page, resting the mouse on a batch's line shows the same small box as on the Run list: each item's ID, title and one plain sentence.
**Batch:** S

From the owner, 2026-12-18 (with a screenshot of the Runner page's lines: "✓ gauntlet Batch R · GT-66 … built · took 70 min", "▶ bettracker Batch A · BT-115, BT-116 … building · 18 min so far", then waiting lines): "same hover thing here i want the description".

What to build: the Runner page's batch lines (BL-63) get BL-68's box, the very same component and words, on every line: built, building, waiting, stopped, skipped. Hovering the name part of the line (repo, batch, IDs) opens it; the bar and the words right of it keep their own hints. Same rules as BL-68 for an item with no `**In short:**`, an item built already (title from that repo's `BUILT.md`) and an ID in no list. No new request to GitHub or Vercel.

Tests (automatic): hover a waiting, a building and a built line → the box lists every ID with title and sentence (the built one says "built already" with its title); leaving closes it; the box stays inside a 1366×768 window on the last line; no new network request on hover.
**Estimate:** build ~10 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min
