# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-43 — "No batch yet · built alone" says what it means
**In short:** An item nobody put in a batch says so in plain words, and says that it will get a session of its own, instead of "No batch yet · built alone".
**Batch:** A

Why: the owner read "No batch yet · built alone" (2026-12-08) and could not tell if it was a choice somebody made or
something missing. It is something missing: the item has no `**Batch:**` line, so it is a batch of its own.

What changes:
- Everywhere the site says "No batch yet", "built alone" or "(no batch)" (batch headings, the Build order page, the
  top-batch label, the messages after moving an item), use the new words. No place keeps the old ones.
- Batch heading: `Not in a batch yet · gets its own session`.
- One short line under that heading, once per heading: `Nobody picked a batch for this one. Pick one with the button
  on the right, or leave it and it is built by itself.`
- The item's own button reads `Pick a batch ▾` instead of `No batch ▾`. What it does stays the same.
- Move messages: `<ID> is now on its own (not in a batch).` and `<ID> is already on its own (not in a batch).`
- The copied build text and the batch rules do not change.

Tests (automatic): the old words appear nowhere in the built site; a Ready item with no batch line shows the new
heading, the line under it and the new button text; the two move messages.

**Estimate:** build ~15–25 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")
