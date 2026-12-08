# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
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
  has an Answer button and nothing to answer.
- gauntlet GT-24 asks three real questions in its `Blocked:` line (notes, board files, "Hide scores" and "⋯"), but
  the row shows only "Waits for: GT-25" and not one of the questions.
Build:
- A row in "Answer these" always shows the question itself, word for word from the `Blocked:` line, one question per
  line when the line holds several, each with its own answer box. Earlier `**Answered**` lines are not shown as open.
- Owner, 2026-12-08: "these items have to be more clear man if it doesnt need an answer then it should just go to
  the to be built next tab". So an item that asks nothing and whose waits have all shipped is never under "Answer
  these", also when it sits under Held: it goes to the list of what to build next ("Run these"), in its project's
  row, with the exact words to say to Claude Code ("build BT-46") and a copy button.
- Every row, in both lists, says in one plain line why it is there ("Asks you 3 things" / "Everything it waited for
  is built"). A 5-year-old must see at once what he has to do.
- Tests: unit for the grouping (question / several questions / no question and shipped, under Ready and under
  Held / still waiting); e2e on
  fixtures of both cases above.

## Held (needs the owner's "go"; never built from "build the backlog")
