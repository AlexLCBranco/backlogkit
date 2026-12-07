# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1, BL-2, ... (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-40 — A feature that vanished from every list is flagged
**In short:** The health line on Home says so when a project's item number is in none of its lists (for example "bettracker BT-52 is in no list"), with the sentence to paste to fix it.
**Batch:** A

From the owner, 2026-12-07: "there can't be features that get lost between planning them here and moving them to the
backlog then building them". He sends 20 to 30 features at a time. Today nothing notices an item that disappears:
`listProblems` (`lib/list-health.mjs`) catches an ID in two lists, a repeated ID and a wrong prefix, but not an ID
that is in none (a session cut it from `FEATURE_BACKLOG.md` and never added it to `BUILT.md`, or a merge dropped it).
- Rule, per repo with a declared prefix (`declaredPrefix`): every number from 1 to the highest one used must be the
  ID of an entry in `FEATURE_BACKLOG.md` (any section) or `BUILT.md`, or be named on a "dropped" line (below). The
  highest one used = the highest `<PREFIX>-n` written anywhere in the repo's three lists (also inside another item's
  text, a `Blocked:` line or a `From` line), so a vanished newest item is still caught when something names it.
- New problem kind `missing`, one per number: text "<repo> <ID> is in no list.", copy "In <repo>: <ID> is not in
  FEATURE_BACKLOG.md or BUILT.md. Find it in git history (`git log -S"<ID>" -- FEATURE_BACKLOG.md BUILT.md`). If it
  shipped, add its line to BUILT.md; if it was never built, put its spec back in FEATURE_BACKLOG.md; if I dropped it
  on purpose, add it to the Dropped line. Then push."
- Dropped on purpose: one line in `FEATURE_BACKLOG.md`'s header (above `## Ready`), `Dropped: BT-12 (why), BT-19 (why)`.
  The parser reads it; those IDs count as accounted for and are never shown as planned. Add the line's format to
  "backlogkit formats" in CLAUDE.md (same text in every repo: say in the report which repos still need it copied).
- It runs in all three places `listProblems` already runs: this repo's `scripts/check-lists.mjs`, the health line on
  Home (BL-37) and the daily all-built workflow (BL-38).
- Checked on 2026-12-07 in Claude chat: bettracker (BT-1 to BT-78) and backlogkit (BL-1 to BL-39) have no missing
  number today. The other repos were not checked: on the first run, list every missing number per repo in the report
  and add nothing to any Dropped line yourself. The owner decides each one.
- Each repo's own `scripts/check-lists.mjs` copy does not get the rule here (other repos are not edited from this
  one): say so in the report so it can be planned per repo.
- Tests: unit tests for `listProblems` (a gap in the middle, the newest ID named only in another item's text, an ID
  on the Dropped line, a repo with no prefix → no check, IDEAS `I-n` numbers ignored); e2e that the health line shows
  the sentence and its copy button from mocked data.

**Estimate:** build ~20–30 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")
