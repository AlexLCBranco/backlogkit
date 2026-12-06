# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1, BL-2, ... (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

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
