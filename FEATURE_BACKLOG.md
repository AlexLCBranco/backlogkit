# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-91 — Smaller screens and split screen
**In short:** Every page of BacklogKit stays usable on the owner's smaller monitor and in a half-screen window.
**Batch:** A
**Why (owner, 2026-12-31, Claude chat, "we gotta fix the view of all our websites on smaller screens and split screens man its fucking terrible", "i started using a smaller monitor and our fucking shit loses a lot of value", and, when the first items only covered five sites, "it should go fro all my apps"):** the sites were drawn for one big window (about 1900 x 870). CalendarKit goes first (CK-201) and writes the rules down; this is the same pass here.
**What:**
1. Blocked until CalendarKit's CK-201 is built: read its `docs/NARROW.md` on that repo's `main` and follow its rules and its order of what gives way.
2. The size that comes first and must look right, not only pass: his smaller monitor, 1280 x 1024 at 100% scale, a full browser window of about 1280 x 890 (measure it). Then half of his big screen (960 wide), half of the small one (640 wide), and his big window (about 1900 x 870), which must not get worse.
3. At each: no sideways scroll of the page, no text over other text, every control reachable.
4. Tables and lists drop columns in a set order and never wrap a row into two.
5. Owner's standing rule (2026-12-31): "a public version of any of his sites must work on every screen size, because it is public; a private site only has to fit the screens he uses". If this repo has a public version, that one is walked from 360 px to 2560 px wide (the sizes of CalendarKit's CK-202).
6. An automated walk with the repo's own browser test tool opens every page at those sizes and fails on sideways overflow or overlapping boxes, in the full check, so he does not test it by hand.
7. The report shows each page at 1280 x 890 and lists what each one drops at each width.
**Tests:** the overflow walk at the sizes above.
**Estimate:** build ~60 to 120 min · suite as the repo's full check

## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min
