# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-44 — Graveyard: dead projects leave every page
**In short:** cartolakit vanishes from Home, Projects, Ideas, Built and Build order, and shows only on a new "Graveyard" page, on a tombstone that says what killed it.
**Batch:** A

Why: Globo ended Cartola FC on 2026-12-09 (no 2027 season), so cartolakit has nothing to plan for. The owner: "I don't
want to see any cartola shit on the main page, hide all that."

- `projects.json`: new status `dead` and two new optional fields, `killedBy` (text) and `diedOn` (YYYY-MM-DD). Set
  cartolakit to `"status": "dead", "killedBy": "Globo ended Cartola FC. There is no 2027 season.", "diedOn": "2026-12-09"`.
  Add `dead` to the `_note` line.
- A dead project, and everything read from its repo, is shown nowhere outside the Graveyard: not in Home's lanes, the
  Projects cards, Ideas, Built, Build order, "Your turn", Stuck, batches, sessions to run and their copy buttons,
  "Added today", list-health warnings ("is in no list" too), the project filter menu, or the jump/search entries.
- New page "Graveyard", last in the page menu, at `#/graveyard`. One tombstone card per dead project: 🪦, the repo name,
  "Killed by: <killedBy>", "Died: <diedOn>", the description, and one line of counts:
  "N planned, N built, N ideas. None will be built." A missing field shows a dash.
- Clicking a tombstone opens that project's planned, built and idea lists below it, read only: no copy button, no
  move, no reason picker, no "Started".
- No dead project: the page says "Nobody has died yet."
- Searching a dead project's code (for example CT-3) still shows the code box with what the item is, plus one line:
  "cartolakit is in the Graveyard." linking to `#/graveyard`. No other result for it.
- `ALL_BUILT.md`, `ALL_BACKLOG.md` and `ALL_IDEAS.md` stay as they are (every repo, dead ones too).
- Automated tests: a dead project appears on none of the five pages and on the Graveyard; the search line; the empty page.

**Estimate:** build ~40–60 min · suite ~? min (a guess)

## Held (needs the owner's "go"; never built from "build the backlog")
