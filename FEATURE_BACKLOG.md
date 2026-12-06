# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1, BL-2, ... (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-31 — "Sessions to run" counts items that are ready to go again
**In short:** A project's next session is right even when an item on top of its backlog has stopped waiting.
**Batch:** A
Today the site treats every item with a `Blocked:` line as blocked when it works out the top batch. But an item
whose `Blocked:` line only names other items (no "?") and whose items have all shipped ("Ready to go again" in
Stuck) is unblocked by Claude Code at the start of the run and built in that run (CLAUDE.md, "backlogkit formats").
Seen live on 2026-12-05: gauntlet GT-14 (Batch A) is "Ready to go again", yet "Sessions to run" says gauntlet's
next session is Batch C (GT-6).
- Everywhere the site works out batches (top batch, "Next session / 2nd / 3rd", "Sessions to run" rows and their
  item lists, sessions left, copy texts, Build order page): an item that is ready to go again counts as not blocked.
- Items that still wait, or that ask the owner something, stay blocked as today.
- Tests: a fixture like the gauntlet case (first Ready item ready to go again in Batch A, an open item in Batch C)
  gives Batch A as the next session, with that item in its list.
**Estimate:** build ~10–15 min · suite ~1 min

### BL-32 — The list-format warning in plain words, with its fix
**In short:** The yellow warning on top of the home page says in everyday words what is wrong and has a button that fixes it.
**Batch:** A
Today it says: `Unknown idea reason tags (shown under "No reason yet"): bettracker I-4: [why: undefined]` and has no
fix. That breaks two rules in CLAUDE.md ("A 5-year-old must understand it"; "A warning always comes with the
button that fixes it").
- One line per idea: `bettracker I-4 has a reason the site doesn't know ("undefined"). Pick one:` followed by the
  same reason picker the Ideas page has (as owner; locked, it says to press "Owner" to fix it).
- Picking a reason saves at once (the existing "reason" move), the line goes away without a reload, and the usual
  message with Undo shows at the bottom.
- The idea's ID opens its card (the search for that code).
**Estimate:** build ~5–10 min · suite ~1 min

### BL-33 — "Your turn": one box on top with only what waits for you
**In short:** The home page starts with one box, "Your turn", that has just two lists: questions to answer and sessions to run.
**Batch:** B
- "Your turn" replaces the "Sessions to run" box on top of the home page. Two parts, in this order:
  1. "Answer these (n)": every stuck item that asks the owner something ("Needs your answer" today), each with its
     project, its sentence, the question and the Answer button, working as in Stuck today.
  2. "Run these (n)": today's "Sessions to run" rows, unchanged.
- A part with nothing in it shows one line ("No questions for you." / today's "Nothing to run yet" text).
- The Stuck section below loses its "Needs your answer" group (those items now live in "Your turn") and is renamed
  "Waiting": it keeps "Ready to go again" and "Still waiting", and is no longer red.
- "Last sessions" moves out of this box (BL-35).
**Estimate:** build ~15–20 min · suite ~1 min

### BL-34 — Number strip: red only for what needs you, nothing said twice
**In short:** The big numbers on the home page show in red only what waits for your answer, and "Done" stops being a big green box.
**Batch:** B
- First tile: "Needs your answer" with the number of questions; red only when it is above 0. Clicking goes to "Your turn".
- Second tile: "Waiting" with the number of items ready to go again plus still waiting, plain colour, with the
  line "3 ready to go again · 3 still waiting" under it. Clicking goes to the "Waiting" section.
- The "Waiting" section's heading no longer repeats that line (it is on the tile right above).
- "Done" is a plain tile like the others; its number is green only while something is new since the last visit (BL-18).
- "Will be built next", "Waiting for your OK" and "Ideas" stay as they are.
**Estimate:** build ~10 min · suite ~1 min

### BL-35 — "Last sessions": one short line per project, below the numbers
**In short:** What each project's last session did is one short line each, under the big numbers instead of on top of the page.
**Batch:** B
- "Last sessions" becomes its own box right under the number strip.
- Each row is one line that never wraps or cuts mid-sentence: project, day ("today" / "Thu 3 Dec"), batch, the IDs.
  No report text in the row. A report whose heading has no batch or IDs shows its heading text instead (at most 60
  characters, cut at a word).
- As today: clicking the row opens the whole report, a shipped ID opens its card, and IDs still planned say "Still to build: …".
**Estimate:** build ~5–10 min · suite ~1 min

## Held (needs the owner's "go"; never built from "build the backlog")
