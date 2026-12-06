# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1, BL-2, ... (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-25 — Batches shown wherever planned items show
**In short:** Every planned item shows its batch, each project's "Will be built next" list is split into batches with the one the next session builds marked "Next session", and each batch has a button that copies what to type in Claude Code.
**Batch:** A
**What:** owner's ask (2026-12-05): since 2026-12-05 every repo builds one batch per Claude Code session (each repo's CLAUDE.md, "Batches"), and that "has to be very clear on backlogkit too". Today the `**Batch:** <letter>` line is only text inside the spec.
- Parser (`lib/lists.mjs`, types in `lists.d.mts`): each item gets `batch`: the letter from a `**Batch:** <letter>` line in its text, else null. `parseShort` stays as it is (the batch line is the second line, "In short" the first).
- Batches of a project, the same way Claude Code reads them: only "## Ready" items have one. Items with the same letter are one batch. A Ready item with no letter is a batch of its own. The top batch is the batch of the first Ready item that is not blocked. Blocked items keep their letter but are not built.
- Home, "Will be built next" (`src/board.ts`, `App.tsx`): inside each project the items sit under a batch heading in file order: "Batch A · 2 items". The project's top batch also says "Next session" and is drawn stronger than the others; the others say "Later session". A Ready item with no letter gets the heading "No batch yet · built alone" in amber, so a missing letter is easy to spot.
- Each batch heading has a copy button (`CopyButton`) with the message for a new Claude Code chat in that repo: the top batch copies `Build the backlog.`, any other batch copies `Build Batch <letter>.`, an item with no letter copies `Build <ID>.`.
- Each project's heading in that lane says how many sessions are left: "5 items · 3 sessions" (sessions = batches with at least one item that is not blocked).
- Stuck lane: a stuck item from "## Ready" shows a small "Batch B" tag on its card, so you can see which batch is short an item. Held items and ideas show no batch.
- Build order page (`src/order.ts`, `OrderPage.tsx`): every Ready item shows its "Batch A" tag next to its project. Rounds stay as they are.
- A help line (the page's usual ⓘ or hint style) says in plain words: "A batch is what one Claude Code chat builds. Open a new chat for each batch."
- `ALL_BACKLOG.md` needs no change: it copies each item's text, so the batch line is already in it.
- The site only shows batches: it never writes or changes a letter. "Held → Ready" (BL-11) keeps adding the item at the bottom of Ready with no letter (a batch of its own, shown as "No batch yet").
**Tests:** unit (`tests/lists.test.ts`): `batch` is read from a spec with the line, is null without it, and "In short" is still read. Unit (board): for a fixture project with batches A (2 items), B (1 blocked + 1 not), one item with no letter and one Held item, the groups, their order, the "Next session" batch, the sessions count and the copied messages are right; when every item of batch A is blocked, B is the top batch. e2e (fixture data with batches added): the home page shows "Batch A · 2 items" with "Next session", its copy button copies "Build the backlog.", a later batch copies "Build Batch B.", the no-letter item shows "No batch yet"; the stuck card shows its batch tag; the Build order page shows a batch tag on a Ready item and none on a Held one.

### BL-26 — "Sessions to run": one list of the Claude Code chats to open next
**In short:** The top of the home page lists the chats to open next, one row per project's next batch, saying what it builds, with a button that copies what to type and a tick to mark the ones you already started.
**Batch:** A
**What:** owner (2026-12-05): backlogkit is "the way of controlling these batches". Uses BL-25's batches (build BL-25 first; same batch).
- A "Sessions to run" block above the lanes on the home page. One row per project that has a top batch: project name, "Batch A", how many items, their IDs, and the copy button from BL-25 (`Build the backlog.`). Opening a row shows each item's "In short" sentence. Where every item of the batch has an `**Estimate:**` line the row shows the total ("about 40 min"); otherwise no time is shown.
- Rows follow the page's project sort. A row whose batch, once built, unblocks items somewhere else says so: "Unblocks: gauntlet GT-14" (from `waits.ts`).
- Under the rows, "Nothing to run yet": projects whose Ready items are all blocked, each with the reason in plain words and what unblocks it ("waits for footykit FK-87 → run footykit Batch E first"; a question to the owner → "needs your answer", linking to its Stuck card).
- "Started" tick on each row: the site cannot see a running Claude Code chat, so the owner ticks the row when he opens the chat. A ticked row is greyed and says "Started <time>". Kept in this browser only (same storage pattern as the page's other choices). It clears by itself when none of that batch's items is in the backlog any more, and the owner can untick it.
- Projects with nothing planned are not listed. With no rows at all the block says "Nothing to build."
**Tests:** unit: for fixture projects (one with batches A and B, one fully blocked on the first project's batch B, one blocked by a question, one with no plan) the rows, their order, the "Unblocks" text and the "Nothing to run yet" reasons are right. e2e: the block shows the rows; copy copies "Build the backlog."; ticking "Started" greys the row and survives a reload; when the fixture's batch is gone from the backlog the tick is gone too.

### BL-27 — Change an item's batch on the site
**In short:** Click an item's batch tag, pick another batch, a new batch or "built alone", and it is saved to the repo at once, with an Undo.
**Batch:** B
**What:** owner (2026-12-05). Owner only, same lock and write path as the Held → Ready move (`api/move.ts`, `lib/moves.mjs`, BL-11).
- A menu on the batch tag of every "## Ready" item (home page and Build order page): the project's batches, each as "Batch A · 2 items" with its items' titles underneath in small text so the right one is easy to pick; "New batch"; "Built alone (no batch)".
- Dragging an item's card onto another batch's heading in "Will be built next" does the same as picking it in the menu. The menu is the keyboard way.
- New move `{ action: "batch", repo, id, batch: "<letter>" | "new" | "none" }`. In the file it sets, replaces or removes the `**Batch:** <letter>` line right under the item's `**In short:**` line, and moves the item's whole text so batches stay together: into an existing batch → after that batch's last item; "new" → the next letter (A–Z) not used under Ready, at the bottom of Ready; "none" → at the bottom of Ready with no line. Nothing else in the item changes. "## Held" items cannot get a batch (plain refusal).
- After the save the page updates without a reload and a message says what happened in plain words with an Undo: "FK-84 is now in Batch B. Undo". Undo puts the file back exactly as it was; if the file changed on GitHub meanwhile it says so and changes nothing.
- Refusals are plain sentences, as today (`MoveError`).
Blocked: waits for backlogkit BL-25
**Tests:** unit (`tests/` for moves): into an existing batch, new batch, none, on a file with batches A, B and a no-letter item: the line and the item's place are right and every other byte is unchanged; a Held item is refused; the next free letter skips used ones. API test: wrong password refused; a 409 from GitHub retries from a fresh read. e2e (mocked API): pick a batch in the menu, the card moves under that heading and the message shows; Undo puts it back; a drag onto a heading sends the same request.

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


## Held (needs the owner's "go"; never built from "build the backlog")
