# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1, BL-2, ... (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-41 — Each project says how many items were added to its plan today
**In short:** Home shows, per project, "Added today: 27" with the list of those items, so after sending a pile of features you check the number against what you sent.
**Batch:** A

From the owner, 2026-12-07 ("add it"): no feature may get lost between planning in Claude chat and the backlog. He
sends 20 to 30 features at a time and will not remember to ask the chat for a receipt, so the site must show the
count by itself. BL-40 covers an item that vanishes after it has a number; this covers the step before.
- "Added today" for a repo = the item IDs that are in its live `FEATURE_BACKLOG.md` (any section) or live `BUILT.md`
  now, and were in neither `ALL_BACKLOG.md` nor `ALL_BUILT.md` as last generated (the daily snapshot committed in this
  repo, `scripts/all-built.mjs`, 09:17 UTC). An item planned and built the same day still counts. Same for new ideas
  in `IDEAS.md`, counted apart ("Ideas added today: 3"), if the snapshot files hold ideas; if they do not, add them
  to what the script generates (a new `ALL_IDEAS.md`, same rules as the other two).
- Read the snapshot from this repo's `main` in the same `/api/projects` round (same cache, no extra request per
  visitor) and return, per project, `addedToday: { since: <the snapshot's commit time>, items: [{ id, title, where:
  'plan' | 'built' }], ideas: [...] }`. If the snapshot cannot be read, say "Can't tell what was added today" in
  plain words: never show 0.
- Home: one line on top, next to the health line: "Added today: 27 in 3 projects" (hidden when 0), which opens the
  list grouped by project: "bettracker · 12" then each `ID — title`, in file order, with "built" on the ones already
  shipped. Under the title, in plain words: "Since 06:17 today (the last daily snapshot)", in the viewer's time.
  Each project's own page/section shows its own "Added today: 12" the same way.
- A 5-year-old must understand it: a short help line, "Count these against what you sent to the chat. A missing one
  was never written down."
- Tests: unit tests for the diff (new planned, new and already built, moved from plan to built = not new, new idea,
  unreadable snapshot); e2e from mocked data: the Home line, the opened list, the count of 0 hidden, the "can't
  tell" sentence.

**Estimate:** build ~20–30 min · suite ~1 min

## Held (needs the owner's "go"; never built from "build the backlog")
