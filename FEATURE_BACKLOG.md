# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-48 — SelfChat's planned items show up (its backlog is a table)
**In short:** SelfChat items like SC-36 appear in BacklogKit like every other repo's items, instead of being skipped.
**Batch:** E
From the owner, 2026-12-14: "i feel like u didnt put some stuff on backlogkit". Checked from Claude chat the same day: every item of the 2026-12-13 batch is in its repo, but selfchat's `FEATURE_BACKLOG.md` writes its items as table rows (`| SC-36 | title | text |` under "## Next", "## Approved", "## Candidate"), and the list reader only reads `### ID — title` headings. `ALL_BACKLOG.md` of 2026-12-14 has no SC-29 to SC-37. The live site was not opened; confirm there first.
- Read selfchat's table rows as items: ID from the first cell, title from the second, the third as the spec text (its first sentence as "In short" when there is none). "## Next" and "## Approved" are planned; "## Candidate" follows the rule the report proposes after reading that file. Do not change selfchat's file (it is built with Codex and keeps its format).
- Everything that works for other repos works for these: search by code (BL-20 box), "Will be built next", added today, `ALL_BACKLOG.md`.
- List health (BL-40) gains a check so this cannot be silent again: a `XX-n` ID written in a repo's backlog file that the reader did not turn into an item is reported as a problem.
**Tests:** unit: a saved copy of selfchat's real backlog gives SC-29 to SC-37 as planned items; the new health check fires on a file with an unread ID; e2e: searching "SC-36" shows its box.

## Held (needs the owner's "go"; never built from "build the backlog")
