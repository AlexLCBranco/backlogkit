# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-82 — "Public vs private" page: what differs between a project's two sites, and which version each is on
**In short:** A new page shows, for every project with two sites, both live versions side by side (red when the public one is behind) and three plain lists: private only, public only, different on each.
**Batch:** A
**Why (owner, 2026-12-25, in Claude chat):** "i need a very clear and easy way of seeing/controlling whats different between the calendarkit private and public versions like a full section on backlogkit or a new made by us website". He accepted a page here over a new site ("yeah fine"), and added: "on the beginning of this chat it was clear that there were problems with the current system the changes are live and at some point the app goes public" (Hoops Calendar had sat on v1.181.0 while calendarkit was v1.218.2, and nothing told him).
**Read in the repos (Claude chat, 2026-12-25):** BL-60 already reads each repo's `SITES.md` and shows a fold on the project's card; rotationkit has the file, calendarkit does not (calendarkit CK-188 adds it, after this item).
**What:**
1. A page "Public vs private" in the menu, one section per project that has a `SITES.md` with two sites.
2. Top of each section: "Private v1.218.2 ↗ · Public v1.181.0 ↗". Same version: grey "same version". Public older: red "public is N versions behind", N counted from the repo's `BUILT.md` versions between the two. A site not live yet: "not live yet". The versions are read on the server from each site's `version.json`, kept for 10 minutes, one request per site, never from the visitor's browser.
3. Three lists in plain words: "Only on the private site", "Only on the public site" and "Different on each site". The third is a new `## Different on each site` heading in `SITES.md`: the reader takes it, and a file without it is still fine.
4. Each line has "change this": it opens the same box as "Your turn" with the line quoted, and what he types is saved for Claude chat to turn into a backlog item. Nothing on this page changes a site or a repo's code.
5. The fold on the project's card (BL-60) stays and links here. A two-site project without the file says so in plain words.
6. Planned items with `**Sites:** private only` or `public only` are listed under the section as "coming", from the backlog already read.
**Tests:** unit: a `SITES.md` with and without the third heading; N from a saved `BUILT.md`; same version; a site that does not answer ("could not read the public site's version", never a guess). e2e with saved copies: the red line for 1.218.2 against 1.181.0, the three lists, "change this" saves the quoted line.
**Estimate:** build ~60 min · suite ~5 min


## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min
