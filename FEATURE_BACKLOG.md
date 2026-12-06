# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1, BL-2, ... (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-28 — Choose which batch runs next
**In short:** Each batch gets "Run this next" and up / down arrows; the order is saved to the repo, so the next Claude Code chat builds the batch you chose.
**Batch:** B
**What:** owner (2026-12-05). The build order of a project's batches is their order in the file, and "build the backlog" builds the top one.
- On each batch heading in "Will be built next" (owner only): "Run this next" (moves the batch to the top of Ready), ▲ and ▼ (one place). New move `{ action: "batch-order", repo, batch, to: "top" | "up" | "down" }`: moves the batch's items as one block; a no-letter item moves as a batch of its own. Letters never change: a letter is the batch's name, not its place.
- Because letters no longer tell the order, each heading also says its place: "Next session", then "2nd", "3rd"... (replaces BL-25's "Later session").
- If the batch moved up has an item that waits for an item in a batch now below it, the message warns in plain words: "FK-88 waits for FK-87 (Batch E). It will be skipped if Batch F runs first." The move still happens.
- Same message + Undo and no-reload update as BL-27. The "Sessions to run" rows (BL-26) and their copied text follow the new order.
Blocked: waits for backlogkit BL-25, backlogkit BL-26
**Tests:** unit: top / up / down on a file with batches A, B, C and a no-letter item move whole blocks and change nothing else; up on the first and down on the last are refused in plain words. e2e: "Run this next" on Batch C puts it first with "Next session", its copy button now copies "Build the backlog." and the old first batch copies "Build Batch A."; the waits warning shows for the fixture's dependent item; Undo restores the order.
**Estimate:** build ~30–45 min · suite ~1 min

### BL-29 — A batch that is too big or in two places says so, with a one-click fix
**In short:** A batch with more than four items, or whose items are not together in the file, shows a plain warning and a button that fixes it.
**Batch:** C
**What:** owner (2026-12-05). The batch rule is 2 to 4 items per batch, together in the file.
- More than four items: the heading shows "Too big for one chat" and a "Split in two" button (owner only): the first half keeps the letter, the second half gets the next free letter and sits right after it. Uses BL-27's move code.
- Items of one letter that are not next to each other in the file: "Batch B is in two places" and a "Put together" button: the later items move up to sit after the batch's first group.
- Both show in "Will be built next" and on the "Sessions to run" row (BL-26), and use the same message + Undo as BL-27.
- No warning based on time: the owner has set no time limit for a session. (Estimate totals are shown by BL-26.)
Blocked: waits for backlogkit BL-25, backlogkit BL-26, backlogkit BL-27
**Tests:** unit: a five-item batch splits 3 + 2 with the right letters and places; a batch in two places is put together; nothing else in the file changes. e2e: both warnings show on fixture batches, each button fixes it and the warning is gone, Undo brings it back.
**Estimate:** build ~25–40 min · suite ~1 min

### BL-30 — What each session did, next to its project
**In short:** Each project shows its last sessions with the report Claude Code wrote (what was built, what was blocked, what you should look at), without opening GitHub.
**Batch:** C
**What:** owner (2026-12-05). Every repo's Claude Code run saves its report at the top of `REPORTS.md` (newest first), with a heading like `## 2026-12-05 — Batch A: FK-80, FK-85` (older ones: `## 2026-12-05 — FK-78, FK-79 (…)`).
- Read `REPORTS.md` from each repo that has one (`lib/github.mjs`, with the other list files, inside the same cache; a repo without the file shows nothing). Parser in `lib/lists.mjs`: each `## ` heading → date, batch letter if named, the item IDs in it, and the text under it.
- "Sessions to run" (BL-26) gets a second part, "Last sessions": the newest report of each project from the last 7 days, newest first: project, date, "Batch A" when named, the IDs, and the report's first line. Opening it shows the whole report as plain readable text. Each ID links to its built card where the page has one.
- A report that names items still in the backlog (left over or blocked) marks them: "Still to build: FK-85".
- Read only: the site never writes a report.
Blocked: waits for backlogkit BL-25, backlogkit BL-26
**Tests:** unit: both heading styles parse (with and without "Batch X:"), IDs and text are right, a file with no headings gives none. e2e: a fixture project with a report shows it under "Last sessions", opens to the full text, and marks a left-over item; a project without `REPORTS.md` shows no row and no error.
**Estimate:** build ~30–45 min · suite ~1 min


## Held (needs the owner's "go"; never built from "build the backlog")
