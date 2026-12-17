# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-66 — Build runner: you can always tell whether it is working, stuck or gone
**In short:** The runner's window and BacklogKit say every few minutes what is being built, for how long, and when Claude last did something, so "is it frozen?" always has a plain answer.
**Batch:** Q

From the owner (2026-12-17): "its just difficult sometimes to figure out if its frozen or not or if its even running". Today the runner prints and reports only when a run starts, a batch starts, a batch ends and the run ends; during a batch (often 20–60 min) the window is silent, and BacklogKit says "No word from the runner" only after the session time limit + 10 min (190 min by default).

What changes:
1. The session's output is read as it comes (Claude Code's streaming output instead of one answer at the end), so the runner knows when Claude last did a step. The session's final words, model check and everything that reads the end result keep working as today.
2. Every 5 min during a batch the window prints one line: `[13:40] Still building gauntlet · Batch R (GT-66): 27 min so far. Claude's last step: 40 s ago.`
3. The window's title (taskbar) shows `Runner: gauntlet · Batch R · 27 min` while a batch builds, and `Runner: finished` / `Runner: stopped` at the end.
4. After 15 min with no step from Claude, the window prints once: `No step from Claude for 15 min. It may be stuck, or running a long test. The runner does not stop it; the session time limit (180 min) still does.` Warn only: the runner never stops a session for being quiet.
5. Every 10 min during a batch the runner saves `RUNNER_STATUS.md` again with a "last sign of life" time and the minutes so far (same file, so no redeploy and no extra site requests: the page's existing once-a-minute check picks it up). The Run list box and the Runner page show `Building gauntlet · Batch R · 27 min so far · last sign of life 4 min ago`, and say plainly it is the runner's last report, not a live view.
6. BacklogKit's "No word from the runner since …" shows after 25 min with no report (two missed 10-min saves plus room), not after 190 min. Its sentence keeps the fix: if the runner's window is gone, start it again.

Cost (owner asked): no extra Claude usage, no extra Vercel requests or builds; about 6 small commits an hour to this repo's `main` while a run goes.

Tests (automatic): stand-in claude that streams steps then goes quiet: the 5-min line, the title text, the 15-min warning printed once and the session not stopped (short times in tests); final words and model check still read from the streamed output; the status save every 10 min with last sign of life; the site shows the "so far · last sign of life" line and the 25-min "No word" sentence, and an old status file without the new fields still shows as today.
**Estimate:** build ~30–45 min · suite ~5 min

### BL-67 — Runner page: a batch that stopped no longer reads as "the runner stopped"
**In short:** A batch that did not finish says "this batch stopped, the runner went on", names the items that were not built, and shows the question waiting on you, instead of a bare "stopped" and a cut-off sentence.
**Batch:** R

From the owner (2026-12-17): "backlogkit says that the runner stopped but the runner still looks like hes running". The run was fine (top line: "The runner is working: batch 6 of 10"); the word "stopped" was on the footykit Batch M row only. That row read `stopped · took 17 min (no guess). The session's last line: …(922), Playwright run locally (271) … **Needs your attention:** - GitHub's` (cut mid-sentence, with raw `**`), while the runner's window had the real reason: "FK-134 was not in BUILT.md after the session", and the session was waiting on a question about FK-134.

What changes:
1. Words. On the Runner page row and the Run list box mark, a stopped batch never says a bare "stopped". While the run goes on: `This batch stopped · the runner went on to the next one`. When the run ended at it: `This batch stopped · the run ended here`. The top line and "The run stopped at …" keep their meaning (the whole run).
2. Why. The runner already checks each ID of the batch against the repo's `BUILT.md` after the session. It writes the result into the batch's line in `RUNNER_STATUS.md` (which IDs are in `BUILT.md`, which are not). The row says it plainly: `Not built: FK-134. Built: FK-135.` An old status file without this shows the row as in point 1, with no "Not built" sentence (never guessed).
3. What you do. For each ID not built, the site looks at that repo's `FEATURE_BACKLOG.md` on `main` (already loaded): if the item has a `Blocked:` line with a question, the row shows `Waiting on your answer:` and the question, with the same link "Your turn › Answer these" uses. If it has none, the row shows `No question found. Read the report` linking to that repo's `REPORTS.md` on GitHub.
4. The session's last line moves into a fold "The session's last words" on the row, closed by default, shown as plain text (no `**`), and when it was cut short it ends with "… (cut short)".
5. The count line stays honest: a stopped batch is not counted as done ("4 of 10 batches done"), and right under it one sentence says `1 batch stopped and needs you: footykit Batch M` (naming each), linking to its row.

Tests (automatic): a status file with a stopped batch while the run goes on, and one where the run ended at it: the two sentences of point 1 on the Runner page and the Run list box; built / not built IDs shown from the new status fields, and an old status file showing no "Not built" sentence; a not-built item with a `Blocked:` question shows the question and link, one without shows the report link; the fold holds the last line without `**` and with "(cut short)"; the "needs you" sentence names the batch; runner side: the status line carries the per-ID result after a session where one ID is missing from `BUILT.md`.
**Estimate:** build ~25–35 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min

