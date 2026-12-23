# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-75 — The runner picks up an answer sent during the run
**In short:** If a batch stopped on a question and you answer it while the runner is still going, the runner builds that batch before the run ends.
**Batch:** A
**Why (owner, 2026-12-23):** "whats the cost of making a feature where the runner would see the answer if i send it mid batch like in this situation". The case: gauntlet Batch H (GT-92) stopped on a question at 04:30, he had the answer minutes later while the runner was on other batches, and nothing would build it until the next run.
**What:**
- Only for a run of the run list. The runner remembers each batch that stopped in THIS run with a question for the owner (the same test the site uses: `src/waits.ts`, `asksOwner` on the item's Blocked note).
- Each time a batch ends, and once more before the run ends, it reads main of those repos again (the fetch it already does: no new pushes, no deployment). A remembered batch whose every question is now answered (the note is `**Answered (...)**`, `asksOwner` is false) and that is buildable by the site's own code (`src/batches.ts`) goes to the end of this run as one new session, with the same copy-button text as any batch.
- Once only: a batch that comes back and stops again is not tried a third time. This is the only exception to "never retry"; a batch that stopped for any other reason is never retried.
- If that repo's later entries were stopped because of this batch, they stay stopped in this run. Only the answered batch comes back.
- Never while a session is running in that same repo: the check happens between sessions only.
- `RUNNER_STATUS.md` and the site say it in plain words: "Answered during the run · built again" (or "· stopped again"). Same save moments as today, no extra saves.
- The run's time guess adds that batch's minutes when it comes back.
**Not in this item:** a running session reading the answer; the site holding an answer back until that repo is free (today an answer sent while a session builds in the same repo moves main under it).
**Tests (automatic):** unit with stand-in claude and throwaway repos, no real session: a batch stops with a question and the note turns "Answered" before the next batch ends → it is built once at the end; not answered → not built; answered but stops again → no third try; stopped for another reason → never retried; one of two questions answered → not built; the status file's words for each case.
**Estimate:** build ~20–30 min · suite ~7 min

## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min
