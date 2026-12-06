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

### BL-36 — The copy button names the exact batch, so a wrong one stops the session
**In short:** The button you paste into Claude Code now says which batch and items the site expects, and Claude Code stops if it sees something else.
**Batch:** A
Why: the site (code) and Claude Code (reading CLAUDE.md) each work out the top batch. When they disagree (BL-31),
the owner only finds out after the wrong thing is built.
- Every button that copies "Build the backlog." (Sessions to run, batch headings, Build order page) copies instead:
  `Build the backlog. backlogkit says the top batch is Batch A: GT-14, GT-21. If you read a different top batch or
  different items on main, build nothing and tell me the difference.`
  The IDs are the ones the session will build (BL-31's rule: ready-to-go-again items in, still-blocked items out).
  An item with no batch: `... says the next item is BD-1 (no batch). ...`.
- Buttons for a batch that is not the top one ("Build Batch C.") get the same ending with that batch's IDs.
- The button's label on the page stays short ("Build the backlog." / "Build Batch C."); only the copied text is long.
- No change is needed in the other repos: the pasted text carries the instruction itself.
- Add one line to "Batches" in this repo's CLAUDE.md saying what the copied text is and that it must name the IDs.
**Estimate:** build ~10 min · suite ~1 min

### BL-37 — "Lists: no problems": a health line on top of the home page
**In short:** The top of the home page says in one line whether every project's lists are fine, and when they are not, shows each problem with its fix.
**Batch:** B
- On every load the site checks each repo's lists it already reads (no extra GitHub requests): an ID that is both
  planned and built; an ID that appears twice in one file; an ID without that repo's prefix; a Ready item without an
  `**In short:**` line; an idea with a reason tag the site doesn't know (BL-32's line moves here).
  Use the same rules as `scripts/check-lists.mjs`, from one shared place in `lib/`, not a second copy.
- No problems: one small green line, "Lists: no problems". Problems: a red line "Lists: 2 problems" with one row per
  problem under it, in plain words with real names ("gauntlet GT-14 is in the plan and in the built list.").
- Every row has its fix. One click where it is safe: planned and built → "Take it out of the plan" (cuts it from
  that repo's backlog, with the usual message and Undo); unknown reason → the reason picker. Otherwise "Copy fix",
  which copies one sentence to paste in that project's Claude Code chat.
- Batch warnings (BL-29) stay where they are; the health line does not repeat them.
**Estimate:** build ~20–25 min · suite ~1 min

### BL-38 — Daily check of every real repo's lists
**In short:** Nothing changes on screen: once a day every project's real lists are checked, and the check fails loudly when one has a problem.
**Batch:** B
Why: the tests use made-up lists, so a problem that only exists in a real repo (like gauntlet's on 2026-12-05)
is never seen by them.
- The daily `all-built` workflow, after it has read every repo, runs BL-37's checks on the real lists and also
  fails if the parser throws or returns an item with no ID or no title.
- On a problem the workflow run fails and its summary lists each problem in the same plain words as BL-37.
  `ALL_BUILT.md` and `ALL_BACKLOG.md` are still written first, as today.
- Unit tests cover the check with one good and one bad set of lists.
**Estimate:** build ~10 min · suite ~1 min

### BL-33 — "Your turn": one box on top with only what waits for you
**In short:** The home page starts with one box, "Your turn", that has just two lists: questions to answer and sessions to run.
**Batch:** C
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
**Batch:** C
- First tile: "Needs your answer" with the number of questions; red only when it is above 0. Clicking goes to "Your turn".
- Second tile: "Waiting" with the number of items ready to go again plus still waiting, plain colour, with the
  line "3 ready to go again · 3 still waiting" under it. Clicking goes to the "Waiting" section.
- The "Waiting" section's heading no longer repeats that line (it is on the tile right above).
- "Done" is a plain tile like the others; its number is green only while something is new since the last visit (BL-18).
- "Will be built next", "Waiting for your OK" and "Ideas" stay as they are.
**Estimate:** build ~10 min · suite ~1 min

### BL-35 — "Last sessions": one short line per project, below the numbers
**In short:** What each project's last session did is one short line each, under the big numbers instead of on top of the page.
**Batch:** C
- "Last sessions" becomes its own box right under the number strip.
- Each row is one line that never wraps or cuts mid-sentence: project, day ("today" / "Thu 3 Dec"), batch, the IDs.
  No report text in the row. A report whose heading has no batch or IDs shows its heading text instead (at most 60
  characters, cut at a word).
- As today: clicking the row opens the whole report, a shipped ID opens its card, and IDs still planned say "Still to build: …".
**Estimate:** build ~5–10 min · suite ~1 min

### BL-39 — Search answers "is it planned or built?" in one line per feature
**In short:** Typing a few words about a feature shows, at the top, one plain line per match saying if it is built, planned or only an idea, and says so clearly when nothing matches.
**Batch:** C
Why: the owner's main use of the site is checking whether a feature he wants is planned and whether it is built.
Today a word search filters the five home lanes and he has to scan them; only an exact code gets an answer box (BL-20).
- A big search box sits on top of the home page, above "Your turn". It is the same search as "Go anywhere"
  (Ctrl+K still works and what is typed shows in both). Matching stays as it is today.
- While searching words, an "Answer" box shows above the lanes with one line per matching item: project, the item's
  one-sentence summary (or title), then its state in bold, in these words:
  - built: `Built 21 Nov (v0.87.0)`
  - under Ready, not blocked: `Planned · Batch A, next session` (or `2nd session`, `3rd`…, or `no batch`)
  - under Ready, blocked: `Planned · waiting for FK-76` / `Planned · needs your answer`
  - under Held: `Waiting for your OK`
  - an idea: `Idea only, not planned (paywall)` with its reason in plain words, or `(no reason yet)`;
    an unassigned idea: `Idea only, no project yet`
- Order: planned, waiting for OK, built (newest first), ideas. At most 8 lines, then "and 12 more below".
  Clicking a line opens that item's card.
- Nothing matches: one line, `Nothing matches "dark mode". It is not planned, built or in the ideas of any project.`
- An exact code keeps BL-20's box and gets no second answer box. The lanes below stay filtered as today.
**Estimate:** build ~15–20 min · suite ~1 min

## Held (needs the owner's "go"; never built from "build the backlog")
