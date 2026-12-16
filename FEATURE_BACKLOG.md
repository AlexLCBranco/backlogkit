# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-60 — Private site and public site, side by side, for every project
**In short:** Each project's card says whether it has one site or two (your private one and the one for everyone), with both links and a plain list of what only your private one has.
**Batch:** A
From the owner, 2026-12-15: "just make it clear the distincitions between the personal and public versions if both exist on backlogkit". Words used everywhere: "Private" (the owner's own copy) and "Public" (the copy for everyone), as calendarkit's `GO_PUBLIC.md` does.
- Source: each repo's `SITES.md` on `main` (rotationkit writes the first one in RK-40; format: line 1 `Private: <url or "not live yet">`, line 2 `Public: <url or "not live yet">`, then `## Only on the private site` and `## Only on the public site`, each a list of `- ` lines). A repo with no `SITES.md` shows "One site" and its `projects.json` link, as today. Read it with the same fetch that reads the other list files (no extra request per page view beyond what the lists already cost; Vercel budget).
- Project card: two labelled links, "Private ↗" and "Public ↗" ("not live yet" shows as grey text, not a link), and a fold "What only the private one has (N)" listing the lines; the same for public-only when it is not "nothing".
- Planned and built items: a spec's `**Sites:** both | private only | public only` line shows as a small chip on the item's card ("Private only", "Public only"; "both" shows no chip). An item with no such line in a repo that HAS a `SITES.md` gets a "Sites?" chip, because there the rule is that every spec says it.
- Going public page: each project's box links to this private / public list.
- A `SITES.md` that does not follow the format shows "(SITES.md could not be read: line N)" on the card, never a guess.
**Tests (automatic):** parser: a full file, "not live yet", "- nothing", a broken line; the card for a repo with and without the file; the three chips; the Going public link.
**Estimate:** build ~30–45 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min

