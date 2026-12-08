# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1, BL-2, ... (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-42 — "Answer these" shows the question, and only real questions
**In short:** Every row under "Answer these" says what you are being asked, and an item that asks nothing is never there.
**Batch:** A
From the owner, 2026-12-08 (screenshot of "Your turn › Answer these (2)"): "gotta answer these 2 for some reason".
Checked that day:
- bettracker BT-46 is under Held with `Blocked: waits for gauntlet GT-23`, no question, and GT-23 is built. The row
  has an Answer button and nothing to answer. What it needs is his OK to build.
- gauntlet GT-24 asks three real questions in its `Blocked:` line (notes, board files, "Hide scores" and "⋯"), but
  the row shows only "Waits for: GT-25" and not one of the questions.
Build:
- A row in "Answer these" always shows the question itself, word for word from the `Blocked:` line, one question per
  line when the line holds several, each with its own answer box. Earlier `**Answered**` lines are not shown as open.
- A Held item whose waits have all shipped and that asks nothing goes to its own group, "Say go", with one plain line
  ("Everything it waited for is built. Build it?") and the exact words to say to Claude Code ("build BT-46"), with a
  copy button. No Answer button there.
- An item with no question and no missing item is never under "Your turn".
- Tests: unit for the grouping (question / several questions / Held and shipped / Held and still waiting); e2e on
  fixtures of both cases above.

## Held (needs the owner's "go"; never built from "build the backlog")
