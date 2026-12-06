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


## Held (needs the owner's "go"; never built from "build the backlog")
