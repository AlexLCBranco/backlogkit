# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-51 — selfchat's table rows: show the feature's name, read its batch and its Blocked note
**In short:** selfchat's cards show the feature's name (not "Approved 2026-12-15."), sit in their real batches, and a blocked one shows as blocked.
**Batch:** A

Owner, 2026-12-15 (screenshot of "Will be built next": four selfchat cards, SC-40 to SC-43, each headed "Not in a batch yet · gets its own session" with only "Approved 2026-12-15." as text): "why does it just say approved". A glitch in this site is top priority (owner's rule, 2026-11-21).

What is wrong, all three in how a table row (BL-48, `tableRow` / `parseBacklog` in `lib/lists.mjs`) is read. The rows on selfchat's `main` today are `| SC-40 | Several pictures in one message | Approved 2026-12-15. Owner: "…". … **Batch:** A |`.
1. The card's text. A table item's `short` is the first sentence of its notes (`firstSentence`), and the card shows `short ?? title`, so the Feature cell ("Several pictures in one message") is never shown. Fix: for a table item with no `**In short:**` line, `short` is the Feature cell (the row's title); the notes are the spec text only. Also make `firstSentence` skip sentences that are only a status stamp (`Approved 2026-12-15.`, `Approved.`, `Candidate.`, a bare date), for anything else that still uses it.
2. The batch. `BATCH_LINE` needs `**Batch:** A` alone on a line; in a row it is the end of the notes cell, so SC-40 and SC-41 (both Batch A), SC-42 (B) and SC-43 (C) each read as no batch: the site shows 4 sessions where the file says 3, and the copy buttons say "Build SC-41." for an item that belongs to Batch A. Fix: for a table item, also read `**Batch:** <letter>` when it ends the notes cell (or is followed only by spaces); take it out of the text shown as the spec.
3. Blocked. `BLOCKED_LINE` needs `Blocked:` at the start of a line; SC-43's cell has "… Blocked: waits for bettracker BT-113. Tests: …" in the middle, so it shows as buildable. Fix: for a table item, a sentence in the notes that starts with `Blocked:` is its Blocked note (through the end of that sentence), with the same two kinds and the same self-unblocking look-up as a normal item.

Do not change selfchat's file or ask for it to be rewritten: the site reads what the repos write. The buttons that write back (batch menu, moves, `lib/moves.mjs`) must keep a table row a table row; if they can't set a batch inside a row yet, say so in the report instead of guessing.

Tests (automatic): a fixture with the four rows above, copied from selfchat's `main`, gives titles "Several pictures in one message" etc. as the cards' text, batches A (SC-40, SC-41), B (SC-42), C (SC-43), SC-43 blocked on bettracker BT-113, and a copy text for the top batch that names SC-40 and SC-41; a row with an `**In short:**` line in its notes still uses it; a row with no batch is still a batch of its own; `### ` items are read exactly as before (existing tests unchanged). One e2e check: no card under "Will be built next" has a text that is only "Approved" plus a date.

## Held (needs the owner's "go"; never built from "build the backlog")
