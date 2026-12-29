# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

From the owner's batch of 2026-12-28 (Claude chat).

### BL-86 — "Copy: build every batch" for one repo
**In short:** A repo's box gets a second copy button whose message makes one Claude Code chat build that repo's waiting batches one after another, each in a fresh helper with a clean memory.
**Batch:** A
**Why (owner, 2026-12-28):** "on backlogkit when i copy a build the backlog i should get the option of copying the backlog and on that message it sets up the repo to build each new batch on a new chat once the previous one finishes".
**What:**
1. What is true first, in plain words on the button's hover: a Claude Code chat cannot open another chat. What it can do is start a helper (a sub-agent) that has its own clean memory, which is what a new chat is for. So the copied message makes the chat a foreman that builds nothing itself.
2. Where: next to "Copy" on a repo in "Will be built next" (`src/batches.ts`, `CopyMessage`). "Copy: build every batch" copies a message that names every batch waiting and not blocked in that repo, in order, with every ID (the BL-36 rule): "Build these batches one after another: Batch A: BT-272, BT-273. Batch Q: BT-278. For each one start a fresh sub-agent that builds exactly that batch by this repo's rules (its own full check, one push, its report) and wait for it. Build nothing yourself. After each one, read its report. Stop the chain at the first batch that was stopped, failed its check or built nothing, and tell me which and why. If main shows different batches or items than these, build nothing and tell me the difference."
3. The "Batches" section of CLAUDE.md, the same text in every repo, gets one rule for this message: one batch per sub-agent, the foreman keeps only each report's ten lines, a `Blocked:` question is never answered by the foreman, and the chain's lines of BL-87 are written.
4. Before shipping, try it once on a throwaway repo with two tiny batches: a sub-agent must be able to run the full check and push. If it cannot, build nothing more, leave this item with a `Blocked:` line saying exactly what failed.
5. The build runner stays as it is; this is for when he is at the PC and wants one repo emptied from the desktop app.
**Chosen in Claude chat, not yet confirmed by the owner:** sub-agents as the "new chat" (the only way one pasted message can do it).
**Tests:** unit: the message for a repo with a blocked batch in the middle (left out, named as left out). e2e: the button copies it; a repo with one waiting batch has no second button.
**Estimate:** build ~60 min · suite ~5 min

### BL-87 — See how far a chain of batches got
**In short:** While a repo builds batch after batch, its box shows a line like "Chain: A built · Q built · R is next · S waiting".
**Batch:** A
**Why (owner, 2026-12-28):** "when i ask a repo to keep building the next batch on backlogkit for that project each on a new session whats the best way of tracking that progress like which batches are done".
**What:**
1. Each batch already ends with one push that moves its items to `BUILT.md` and adds `## <date> — Batch A: <IDs>` to `REPORTS.md`, which the site reads. The chain adds two lines to `REPORTS.md`, written by the foreman of BL-86: at the start `## <date> — Chain started: Batch A, Batch Q, Batch R` and at the end `## <date> — Chain ended: built A, Q · stopped at R: <why in one sentence>` (or "built all 3"). `REPORTS.md` is a list file, so these pushes deploy nothing.
2. The site: on that repo's box in "Will be built next" and on the Runner page, one strip, a piece per batch of the chain: "built 12:40" (green, opens its report), "is next" (the first one with no report yet), "waiting", "stopped: <why>" (red, with the button that copies the message to go on from there).
3. Said plainly under it, as everywhere on this site: "This is the last thing the chat reported. The site cannot see whether it is still working." A chain with no new line for 3 hours says "No word since 14:10".
4. The build runner's runs show in the same strip from their own status, so there is one way to read progress, whoever is building.
**Tests:** unit: the strip from fixtures of `REPORTS.md` (started; two built; stopped; ended; nothing for 3 hours). e2e: a repo with a chain shows the strip and a stopped piece has its copy button.
**Estimate:** build ~60 min · suite ~5 min

From the owner's batch of 2026-12-28, second message (Claude chat).

### BL-88 — "Public vs private" as one clear table per project
**In short:** The Public vs private page becomes a table per project: one row per feature, a Private and a Public column, grouped by part of the site, with filters and plain buttons in place of "change this".
**Batch:** B
**Why (owner, 2026-12-28, picture of calendarkit's two bullet lists, 20 and 3):** "the public vs private thing will escalate a lot the page has to look insanely better man this looks lazy". And of the "change this" buttons: "what will the change this button do exactly it has to be incorporated on this new redesigned section".
**What:**
1. Where: `src/BothSitesPage.tsx` (BL-82). The head of each project stays (name, both live versions, red when the public one is behind).
2. Under it, one table in place of the two bullet lists. A row is one difference from `SITES.md`, in the owner's words as written there. Columns: the feature · Private · Public. A cell is a green tick, a grey dash, or the words of that site when the two differ ("Live scores" / "Scores once a day"). Rows keep one height; long words wrap, nothing is cut with "…".
3. Rows are grouped under small headings by part of the site. The group is the first word of the difference's id in `SITES.md` where the repo gives one (calendarkit's `@site <id>` lines: slate, cup, schedule, standings…); a row with none goes under "Other". Never guess a group from the sentence.
4. Over the table, filter chips with their counts: "All 23 · Only private 20 · Only public 3 · Different 0". One click, remembered per project, a step of ← →.
5. Items planned for only one site (today's "coming" list) are rows too, greyed, with their ID and "planned" in the cell of the site they are for.
6. "change this" goes. Each row has a "⋯" at its right end with what can be asked, in plain words, only the ones that make sense for that row: "Put this on the public site too", "Take this off the public site", "Make it private only", "Something else…" (the typing box of today). Said once under the page's title: "These buttons change no site. They save your wish as an idea in that project, for Claude chat to plan." A click saves the same idea as today (BL-82's `AnswerForm` path) with the sentence chosen, confirms in one line with Undo, and marks the row "asked 28 Dec" until that idea leaves the project's ideas.
7. A project with no `SITES.md` or an unreadable one keeps today's plain sentence.
**Chosen in Claude chat, not yet confirmed by the owner:** the table layout itself (he asked for "insanely better", no design); grouping by the id's first word; the three ready-made sentences.
**Tests:** unit: rows, groups and counts from fixtures of `SITES.md` (only private, only public, different, planned, no id). e2e: the filters; a row's menu saves an idea with the chosen sentence and Undo takes it back; no row is cut at 1900 px wide.
**Estimate:** build ~90 min · suite ~5 min

### BL-89 — The runner always says when the whole run should end
**In short:** The Runner page always shows an end time for the whole run, also when one batch has no time estimate.
**Batch:** C
**Why (owner, 2026-12-28, picture of the Runner page: "3 of 17 batches done · about 21%", then "No guess: selfchat Batch A has no time estimate."):** "i need a estimate end time for the whole runner session in here".
**What:**
1. Where: `src/runProgress.ts` and `src/RunnerPage.tsx`. Today one batch with no estimate replaces the whole line with "No guess: …".
2. New line, always there while a run is going, in large type right under the bar: "Should end around 04:40 · about 6 h 10 min left (a guess)". It adds the guesses of the batch being built (what is left of it by the clock) and of every waiting batch, plus the full-check waits already seen in this run, averaged, per waiting batch.
3. A batch with no estimate is counted with the average of what that repo's batches really took in `BUILT.md` (the "took N min" numbers, last 10). The line then ends with "counting selfchat Batch A as 45 min, its repo's usual". A repo with no measured batch at all: the line says "at least" in front and ends with "not counting selfchat Batch A: no time known".
4. A batch building past its guess moves the end time with the clock, never back.
5. When the run is over the same place says "Ended 04:52 · took 7 h 02 min (the first guess was 6 h 30)".
**Tests:** unit: every case above from fixtures (all guessed; one missing with repo history; one missing without; a batch over its guess; ended). e2e: the line is on the Runner page while a run is going.
**Estimate:** build ~45 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min
