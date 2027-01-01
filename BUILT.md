# Built — backlogkit

Shipped work only, newest first. Planned work is in `FEATURE_BACKLOG.md`, never here.
New entries name their backlog ID (see CLAUDE.md, "Feature backlog, built list and ideas").
Suite time: last ~6.3 min (2027-01-01) · longest ~8.8 min (2026-12-23)

## 2027-01-01
- BL-91 — Smaller screens and split screen (v1.83.0) (took 42 min, suite 6.3 min)
  Every page fits your 1280 x 1024 monitor and half of either screen: nothing sideways, nothing cut, the header two lines, and each line of the run list stays one row. What each page drops is in `docs/NARROW.md`.

## 2026-12-30
- The Runner page always has a proper “Start the runner” button when a run stopped (v1.82.1) (took 1 min, suite 5.2 min)
  When the runner has said nothing for too long, the page now has the button next to “start it again”; after a cut-off the button looks like a button, not like plain text.
- BL-90 — The “Start the runner” button stays on the page while the site thinks a run is going (v1.82.0) (took 4 min, suite 5.4 min)
  After a power cut the button is there right away, on the Run list and on the Runner page, with the words “PC went off or the window was closed? Start it again. If a run is still going, nothing happens.”
- BL-89 — The runner always says when the whole run should end (v1.81.0) (took 3 min, suite 5.6 min)
  Right under the bar the Runner page says in large type “Should end around 04:40 · about 6 h 10 min left (a guess)”, also when a batch has no time estimate (it then says what it counted for it); a finished run says when it ended and how long it took.
- BL-88 — “Public vs private” as one clear table per project (v1.80.0) (took 5 min, suite 5.4 min)
  Each project with two sites has one table: a row per feature, what the private and the public site have, and grey rows for what is planned for only one; filters with counts on top, and a “⋯” on each row saves your wish as an idea, marks the row “asked 28 Dec” and has an Undo.
- BL-87 — See how far a chain of batches got (v1.79.0) (took 5 min, suite 6.1 min)
  While a chat (or the build runner) builds batch after batch, its project’s box and the Runner page show one line like “Chain: A built 12:40 · Q is next · R waiting”; a built one opens its report, and a stopped one says why and has the button to go on.
- BL-86 — “Copy: build every batch” for one repo (v1.78.0) (took 9 min, suite 6.1 min)
  A project with two or more batches waiting has a second copy button: its message makes one Claude Code chat build them all, one after another, each in a fresh helper with a clean memory, and stop at the first one that goes wrong.

### Internal
- The daily check that every repo has the same rules asks GitHub less, so it is refused less often (`scripts/check-copies.mjs`)

## 2026-12-28
- Only stopped batches that really need you are counted (v1.77.1) (took 2 min, suite 6.2 min)
  “Take off the 2 that can't be built” leaves a stopped batch on the Run list when the runner will try it again, and the Runner page says “1 batch stopped and needs you” only when it does.
- BL-85 — A stopped label says it is from the last run and that the batch will be tried again (v1.77.0) (took 5 min, suite 6.3 min)
  A batch that stopped in a run that is over reads “Stopped in the last run (today 02:15) · the runner will try it again” in plain grey; it is orange only when it needs you, and a click opens what happened in that run.
- BL-84 — A runner session never asks about a blocked item in its batch (v1.76.0) (took 15 min, suite 6.7 min)
  When part of a batch is blocked, the runner's session builds the rest and never ends on a question; the batch counts as built, its line says “GT-144 was left out: it is stuck, so it can't be built yet.”, and that project's next batches still run.
- BL-83 — The runner names a batch's items as they are now, not as they were when it was picked (v1.75.0) (took 7 min, suite 6.7 min)
  If a batch on the Run list changed after you picked it, the runner builds it as it is now, and the Runner page says so (“BT-279 was added to this batch after you picked it.”).

## 2026-12-26
- BL-82 — "Public vs private" page: what differs between a project's two sites, and which version each is on (v1.74.0) (took 8 min, suite 7.3 min)
  A new page “Public vs private” shows both live versions of every project with two sites (red “public is 57 versions behind” when the public one is older), three lists (only private, only public, different on each) and what is planned for just one of them; “change this” on a line saves your words as an idea in that project.

### Internal
- The build runner’s tests are in two files that run side by side, so the full check fits in its 10 minutes again (v1.74.0)

## 2026-12-25
- BL-81 — Run list: take a whole repo off the list in one click (v1.73.0) (took 6 min, suite 8.4 min)
  The Run list has one chip per repo with its count (“calendarkit 11 ✕”): ✕ takes all of that repo's batches off at once, with an Undo that puts each one back in its place, and a click on the name lights its lines; new buttons add all of one repo's batches, or take off the ones that can't be built.

## 2026-12-23
- The build runner no longer disturbs a chat that works in another repo (v1.72.1) (took 5 min, suite 6 min)
  When the runner read a repo's plan while a chat was working in that folder, that chat's “git pull” could fail; now the runner reads it without touching the folder's own files. This was also why the “side by side” test failed now and then.
- BL-80 — A stopped batch says what is finished but not pushed (v1.72.0) (took 12 min, suite 5.9 min)
  When the runner stops a batch, its line says what is left on the PC (“RK-46 is committed on this PC but not pushed (2 commits)”), names the files that are not committed, and gives the one sentence to paste that finishes it, with a copy button on the Runner page.
- BL-79 — A repo skipped for uncommitted changes is tried again at the end of the run (v1.71.0) (took 11 min, suite 5.9 min)
  If the runner skips a repo because its folder has changes that are not committed (or is not on main), it looks again once after everything else and builds it if it is ready (“Skipped at first · folder was ready at the end · built”); before a run, the Run list box says “gauntlet: changes not committed, the runner will skip it and look again at the end”.
- BL-78 — Waiting for the full check does not count against the time limit, and BacklogKit says "waiting" (v1.70.0) (took 16 min, suite 5.9 min)
  A batch that only stands in line for its big final check now says “waiting for the full check · gauntlet has it · 34 min in line · built for 9 min” in its own colour; that wait no longer gets it stopped at 180 min (only 180 min of waiting does, and it says so), and a check that runs longer than 30 min is named on the Runner page.
- BL-77 — The full check is a real queue, and the runner's session goes first (v1.69.0) (took 4 min, suite 5.9 min)
  Nothing looks different on the site: builds that wait for their big final check stand in line in the order they asked, one the runner started goes ahead of ones you started by hand, and the waiting line says who has the check and how many are ahead.
- BL-76 — Only one full check runs on the PC at a time (v1.69.0) (took 4 min, suite 8.8 min)
  Nothing looks different: when two builds are going on the PC, the second one waits its turn to run its big final check, so neither is slowed down and cut off.
- BL-75 — The runner picks up an answer sent during the run (v1.69.0) (took 10 min, suite 8.8 min)
  If a batch stops on a question and you answer while the runner is still going, it builds that batch once more at the end of the run, and the line says “Answered during the run · built again” (or “· stopped again”).

## 2026-12-22
- BL-74 — Backlog saves stop using up Vercel's deployments in every repo (v1.68.0) (took 213 min, suite 27 min)
  Nothing looks different: saving backlog items, ideas, built lines and reports in 12 more repos no longer counts against Vercel's 100 deployments a day; every other change still puts that site live by itself.

## 2026-12-19
- BL-73 — Run list: an "i" button opens a batch's items, and the box covers no other line (v1.68.0) (took 2 min, suite 8.7 min)
  Each line of the Run list and of the Runner page has a small "i" button that opens what its items are, in a box under that line that pushes the next lines down; resting the mouse on a line opens nothing any more.

### Internal
- One slow build-runner test has a 60 s limit like its neighbours, so it no longer fails when the PC is busy (v1.68.0)

## 2026-12-18
- BL-72 — Backlog saves stop using up Vercel's deployments (v1.67.1) (took 16 min, suite 8 min)
  Nothing looks different: saving only a backlog item, an idea, a built line or a report here no longer counts against Vercel's 100 deployments a day; every other change still puts the site live by itself.
- BL-70 — Answer box: Enter sends, and the button says "Send" (v1.67.0) (took 1 min, suite 6.8 min)
  In "Your turn", Enter in an answer box sends your answer once, Shift+Enter makes a new line, and the button is called "Send" instead of "Save" (also after "Unstick").
- BL-71 — The build runner's status saves stop using up Vercel's deployments (v1.66.1) (took 11 min, suite 6.7 min)
  Nothing looks different: the Run list, the PC check and the runner's status are now kept on their own branch on GitHub, so saving them no longer counts against Vercel's 100 deployments a day.
- BL-69 — Runner page: hover a line to see what its items are (v1.66.0) (took 1 min, suite 6.3 min)
  Resting the mouse on a batch's name on the Runner page opens the same small box as on the Run list, on every line: built, building, waiting, stopped or skipped.
- BL-68 — Run list: hover a line to see what its items are (v1.65.0) (took 3 min, suite 6.3 min)
  Resting the mouse on a Run list line opens a small box right by it with each item's ID, title and one plain sentence (a dash when it has none), or “built already” / “not in the plan any more”; it also opens with the keyboard.

### Internal
- The Run list tests no longer fail just after midnight (v1.67.0)

## 2026-12-17
- Phone header: the place tabs can never push the page wider, whatever the font (v1.64.2) (took 20 min, suite 6.6 min)
  Nothing looks different on your phone; with the wider fonts GitHub's test machine uses, the tabs now squeeze into their row instead of making the page scroll sideways.
- Phone header: the eight place tabs fit 390 px with wider fonts too (v1.64.1) (took 22 min, suite 6.8 min)
  On a phone, "Build order" and "Going public" now take two lines and the tab labels are a little smaller, so the page never scrolls sideways (it did by 12 px with the fonts GitHub's test machine uses, which failed every check since the Runner tab came).
- BL-67 — Runner page: a batch that stopped no longer reads as "the runner stopped" (v1.64.0) (took 15 min, suite 6.6 min)
  A stopped batch now says "This batch stopped · the runner went on to the next one" (or "· the run ended here"), lists "Not built: FK-134. Built: FK-135.", shows the question waiting on you with an "Answer it" link (or "No question found. Read the report"), keeps the session's last words in a closed fold as plain text ending "… (cut short)" when cut, and a line under the count says "1 batch stopped and needs you: footykit Batch M".
- BL-66 — Build runner: you can always tell whether it is working, stuck or gone (v1.63.0) (took 26 min, suite 6.5 min)
  While a batch builds, the runner’s window says every 5 min “Still building <repo> · Batch X (IDs): N min so far. Claude’s last step: … ago.”, its title shows “Runner: <repo> · Batch X · N min” (then “Runner: finished” or “Runner: stopped”), it warns once after 15 min with no step from Claude (never stops it for that), and the Run list box and the Runner page show “Building <repo> · Batch X · N min so far · last sign of life N min ago” from a status saved every 10 min, with “No word from the runner” after 25 min instead of 190.
- BL-65 — Build runner: after a power cut, starting it again goes on where it stopped (v1.62.0) (took 20 min, suite 4.9 min)
  After a power cut or a closed window, the next start removes the left-over locks (one line each), saves the old run as “cut off” (the Run list box and the Runner page say “The last run was cut off at <time> … while building <repo> Batch X. Start the runner to go on.”), builds that batch again in a new session in its folder as it is, told first that it was cut off, shows “continued after a cut-off” on its line, and then builds the rest of the Run list.
- BL-64 — Build runner: one folder with uncommitted changes no longer stops the whole run (v1.61.0) (took 16 min, suite 4.6 min)
  A repo whose folder is not ready (changes not committed, not on main, no folder in the config) is skipped with “skipped: <repo>: <reason>”, every other batch is still built, the changed files (15 at most, then “and N more”) show in the window, the summary and the Run list box, and the summary ends with what to do for each skipped repo.
- BL-63 — A Runner page with progress bars and percentages (v1.60.0) (took 18 min, suite 3.9 min)
  A new “Runner” tab (and “See the bars ›” in the Run list box) shows the run as one big bar (“3 of 5 batches done · about 68%”), a bar and plain words per batch, and “About N min left · should end around HH:MM (a guess)”; a batch past its guess turns yellow at 95% with “over the guess by N min”.

## 2026-12-16
- BL-62 — The Run list says when the runner is working, and on what (v1.59.0) (took 12 min, suite 4.7 min)
  While a run goes, the box says “The runner is working: batch 3 of 11 · … Last report 00:31.”, each line shows ✓ / ▶ / ■ / –, and the page asks for news once a minute; a quiet runner turns into “No word from the runner since …”, and an ended run into one summary line with Hide.
- BL-61 — Run list: what is left out, and what it will unlock (v1.58.0) (took 21 min, suite 4.7 min)
  Next to “Run list” are two folds: “Can be built, not in the list” (with Add) and “Will come unstuck”, which warns, with a one-click fix, when a stuck item would be built before the thing it waits for or not at all.
- Run list box: a little less space between its lines (v1.57.2)
  The top batch box fits on a 1366×768 screen again with a full Run list; CI had found it 13 px too low since BL-58.
- Project card: the site links have a line of their own (v1.57.1)
  "One site" or "Private ↗ · Public ↗" sits on its own line under the card's info line, so that line no longer wraps into three.
- BL-60 — Private site and public site, side by side, for every project (v1.57.0) (took 9 min, suite 3.8 min)
  A project with a SITES.md shows "Private ↗" and "Public ↗" on its card ("not live yet" in grey), a fold with what only the private one has (and the public one, when it has something), and items get a "Private only", "Public only" or "Sites?" chip; a project without one says "One site" with its link, and each Going public box links to its card.

## 2026-12-15
- BL-59 — A "Start the runner" button in the Run list box (v1.56.0) (took 6 min, suite 3.6 min)
  After running `scripts\build-runner.cmd --install-button` once, the Run list box has a "Start the runner" button (choose Open in the browser's question); a second start while a run is going says "A run is already going." and starts nothing.
- BL-58 — BacklogKit shows whether the PC is ready for the runner (v1.55.0) (took 13 min, suite 3.6 min)
  The Run list box has a line from the runner's last check of your PC: "PC ready for every repo on the list · checked today 21:40", or per repo why not (no folder in the config, not on main, changes not committed), with when it was checked and the check command to copy; `build-runner.cmd --check` does only that check.
- BL-57 — The Run list box says in words what a double-click would build right now (v1.54.0) (took 10 min, suite 3.6 min)
  On top of the Run list one sentence says what the runner would build if started now (or that it builds nothing, with the "Add every batch" button beside it), a muted line says what the site can't promise, and every batch not on the list says "Not on the run list: the runner will not build it."
- BL-55 — Run list: pick the batches in BacklogKit, and the build runner builds exactly those, in that order (v1.53.0) (took 19 min, suite 3.2 min)
  "Will be built next" has a Run list box (add, ▲ ▼, Remove, "Add every batch that can be built", Clear, each with Undo) and an "Add to run list" button on every batch; build-runner.cmd now builds only those batches in that order, and --all follows the page's order.
- BL-54 — Build runner: sessions use the model set in the config, and the window says which model each one used (v1.52.0) (took 7 min, suite 1.7 min)
  Each round's start line says "on Opus 5.5, Medium", the "session ended" line says which model it really ran on (or "not reported"), a different one gives a Warning line, and a model or effort Claude Code does not accept stops the run before any session.
- BL-53 — Going public: "Waiting on you" first, each decision with its reasons (v1.51.0) (took 6 min, suite 1.8 min)
  Each site's open steps start with yours under "Waiting on you", a top line counts them across sites, and a step that names a notes section has a "Why / details" fold with that section.
- Build runner: the dry run warns about a folder a real run would stop at (v1.50.1) (took 5 min, suite 1.5 min)
  With --dry-run, a repo whose folder is not on main or has changes not committed now says why a real run would stop there.
- BL-52 — Build runner: one script that opens a new Claude Code session for each batch, one after the other (v1.50.0) (took 23 min, suite 2.2 min)
  Double-click scripts/build-runner.cmd and it builds each repo's top batch in a fresh session, then the next, and stops at the first batch that did not ship or at the usage limit, with a summary per repo.
- BL-51 — selfchat's table rows: show the feature's name, read its batch and its Blocked note (v1.49.0) (took 4 min, suite 1.0 min)
  selfchat's cards now show the feature's name, sit in their real batches (A: SC-40 and SC-41, B, C), and SC-43 shows as stuck until bettracker BT-113 ships.
- BL-50 — Home's first screen is the real "Will be built next" section, batch boxes and all (v1.48.0) (took 8 min, suite 0.9 min)
  Home now opens on "Will be built next" with its batch boxes and copy buttons; above it only the search box and one "Your turn" line, and the numbers and the full "Your turn" box come after it.
- BL-49 — A batch move that did not reach GitHub is never shown as saved (v1.47.0) (took 7 min, suite 1.0 min)
  After every move the site reads GitHub again; if the new order is not there, the old order stays on screen and a red line says "Not saved", with the reason.

### Internal
- Runner tests no longer push a test PC check to the real repo: every test that starts the runner uses a throwaway clone (a guard test checks it)

## 2026-12-14
- Notes under other headings are no longer counted as planned items (v1.46.1)
  SelfChat's spec notes (Design, Batches, Tests...) no longer count as planned items, so its card says 9 planned and the daily lists check stops failing on them.
- BL-48 — SelfChat's planned items show up (its backlog is a table) (v1.46.0) (took 12 min, suite 1.7 min)
  SelfChat's SC-29 to SC-37 now show like every other repo's items, and the health line warns if an item is ever written in a way BacklogKit cannot read.

### Internal
- The local Playwright run can use another port (E2E_PORT=4191) when 4190 is taken by another project's preview (v1.46.0)

## 2026-12-13
- BL-47 — A "Going public" page: the steps left before each site can be shown to strangers (v1.45.0) (took 7 min, suite 1.0 min)
  A new "Going public" tab shows, for each project with a GO_PUBLIC.md, its public name, status, how many steps are left and who does each; done steps and notes are folded.

## 2026-12-11
- BL-46 — The name is written "BacklogKit" (v1.44.0) (took 2 min, suite 1.0 min)
  The browser tab, the logo's hover and the words the copy buttons paste say "BacklogKit"; the repo keeps its name "backlogkit" in lists and chips.
- BL-45 — Home: "Will be built next" shows on the first screen (v1.43.0) (took 4 min, suite 1.0 min)
  Home opens with a small "Your turn" (one line per row), then every item ready to build in build order, one line each, then the numbers as one thin line.

### Internal
- BL-45 follow-up: the ⓘ marks are no longer part of the heading text, so "Answer these (1)" reads as before (v1.43.1)

## 2026-12-09
- BL-44 — Graveyard: dead projects leave every page (v1.42.0) (took 6 min, suite 0.7 min)
  cartolakit is gone from Home, Projects, Ideas, Built, Build order and every menu; a new last tab, "Graveyard", shows its tombstone (what killed it, when, its counts), and a click shows its lists, read only.

## 2026-12-08
- BL-43 — "No batch yet · built alone" says what it means (v1.41.0) (took 3 min, suite 0.8 min)
  An item nobody put in a batch is now under "Not in a batch yet · gets its own session", with one line saying what to do, and its button reads "Pick a batch ▾".
- On a phone the six number tiles on Home sit three per row (v1.40.1) (took 3 min, suite 0.9 min)
  They were all in one row and the last one ("Done") could stick out of a narrow window; this also turns the CI check green again.
- BL-42 — "Answer these" shows the question, and only real questions (v1.40.0) (took 11 min, suite 0.9 min)
  Every row under "Answer these" says "Asks you 3 things" and shows each question word for word with its own Answer button; an item that asks nothing and has nothing left to wait for is under "Run these" instead, with "Build BT-46." to copy, and every row there says why it is there.
- BL-41 — Each project says how many items were added to its plan today (v1.39.0) (took 8 min, suite 0.9 min)
  Under the "Lists" line, Home says "Added today: 27 in 3 projects" (hidden at 0); a click lists them by project as "ID — title", with "built" on the shipped ones, "Since 06:17 today (the last daily snapshot)" and a line on what to count them against; each project's card has its own "Added today: 12", and new ideas are counted apart.

## 2026-12-07
- BL-40 — A feature that vanished from every list is flagged (v1.38.0) (took 8 min, suite 0.8 min)
  The "Lists" line on top of Home now says when a project's item number is in none of its lists, such as "footykit FK-41 is in no list.", with a "Copy fix" sentence to paste in that project's chat; numbers on a "Dropped:" line in the backlog's header are fine.

## 2026-12-06
- BL-39 — Search answers "is it planned or built?" in one line per feature (v1.37.0) (took 7 min, suite 0.9 min)
  A big search box sits on top of the home page (the same search as Ctrl+K); typing a few words shows an "Answer" box with one line per match, such as "demo · First thing · Planned · Batch A, next session" or "Built 21 Nov (v0.87.0)" or "Idea only, not planned (paywall)", and says "Nothing matches …" when nothing does; a click opens the item's card.
- BL-35 — "Last sessions": one short line per project, below the numbers (v1.36.0) (took 1 min, suite 0.9 min)
  "Last sessions" is its own box right under the big numbers, with one line per project that never wraps: project, day, batch and IDs (or the report's heading, cut at a word, when it names neither); clicking a row still opens the whole report.
- BL-34 — Number strip: red only for what needs you, nothing said twice (v1.35.0) (took 2 min, suite 0.9 min)
  The big numbers now start with "Needs your answer" (red only when above 0, a click goes to "Your turn"), then "Waiting" in a plain colour with "3 ready to go again · 3 still waiting" under it; the Waiting heading no longer repeats that line, and "Done" is a plain tile whose number is green only while something is new.
- BL-33 — "Your turn": one box on top with only what waits for you (v1.34.0) (took 5 min, suite 0.9 min)
  The home page starts with "Your turn": "Answer these" lists every item that asks you something, with its Answer button, then "Run these" lists the chats to open. The Stuck section below is now called "Waiting", is no longer red, and keeps only "Ready to go again" and "Still waiting".
- BL-38 — Daily check of every real repo's lists (v1.33.0) (took 5 min, suite 1.0 min)
  Nothing changes on screen: the daily all-built run now checks every project's real lists with the home page's rules (and for items with no ID or title); it still writes ALL_BUILT.md and ALL_BACKLOG.md, then fails with each problem listed in plain words in its summary.
- BL-37 — "Lists: no problems": a health line on top of the home page (v1.32.0) (took 7 min, suite 1.0 min)
  The top of the home page says "✓ Lists: no problems" in green, or "⚠ Lists: 2 problems" in red with one plain row per problem ("gauntlet GT-14 is in the plan and in the built list.") and its fix: "Take it out of the plan" or the reason picker as owner (saved at once, with Undo), else "Copy fix" with one sentence for that project's Claude Code chat. The yellow unknown-reason warning (BL-32) is now one of these rows.
- BL-36 — The copy button names the exact batch, so a wrong one stops the session (v1.31.0) (took 3 min, suite 1.0 min)
  The "Build the backlog." / "Build Batch C." buttons still show the short text, but now copy which batch and IDs the site expects (for example "backlogkit says the top batch is Batch A: GT-14."), and tell Claude Code to build nothing if it reads something else.
- BL-32 — The list-format warning in plain words, with its fix (v1.30.0) (took 4 min, suite 1.0 min)
  The yellow warning now says "bettracker I-4 has a reason the site doesn't know ("undefined"). Pick one:" with the reason picker (as owner); picking saves at once, the line goes away, and the message at the bottom has Undo. The ID opens its card.
- BL-31 — "Sessions to run" counts items that are ready to go again (v1.29.0) (took 5 min, suite 1.0 min)
  An item whose wait is over ("Ready to go again") now counts in its batch: its project's next session, the batch headings, "Sessions to run" and the batch arrows all follow it, and it shows inside its batch with a green "ready to go again" tag.

### Internal
- e2e: the marquee test scrolls its lane into view before measuring (the BL-37 health line can push it below the window)

## 2026-12-05
- BL-30 — What each session did, next to its project (v1.28.0) (took 4 min, suite 0.8 min)
  "Sessions to run" has a second part, "Last sessions": each project's newest report from its REPORTS.md in the last 7 days (date, batch, IDs, first line); click it to read the whole report, a shipped ID opens its card, and items still planned say "Still to build: …".
- BL-29 — A batch that is too big or in two places says so, with a one-click fix (v1.27.0) (took 4 min, suite 0.8 min)
  A batch with more than four items says "Too big for one chat" with "Split in two", and a batch whose items are apart in the file says "Batch B is in two places" with "Put together", on its heading and its "Sessions to run" row; same message and Undo as moving an item.
- BL-28 — Choose which batch runs next (v1.26.0) (took 3 min, suite 0.5 min)
  As owner, each batch heading in "Will be built next" has "Run this next", ▲ and ▼; headings now say their place ("Next session", "2nd", "3rd"…), the copy texts and "Sessions to run" follow the new order, and moving a batch above what it waits for says so in plain words.
- BL-27 — Change an item's batch on the site (v1.25.0) (took 7 min, suite 0.5 min)
  As owner, click an item's batch tag (home page or Build order page) and pick another batch, "New batch" or "Built alone", or drag its card onto another batch; it is saved at once and a message at the bottom says "AL-1 is now in Batch B." with an Undo.
- BL-26 — "Sessions to run": one list of the Claude Code chats to open next (v1.24.0) (took 2 min, suite 0.8 min)
  A "Sessions to run" box on top of the home page has one row per project's next batch (its IDs, "about 30–40 min", what it unblocks, and a button that copies "Build the backlog."), a "Started" tick kept in this browser, and "Nothing to run yet" saying what each fully stuck project waits for.
- BL-25 — Batches shown wherever planned items show (v1.23.0) (took 8 min, suite 0.8 min)
  "Will be built next" puts each project's items under batch headings ("Batch A · 2 items"), the one the next chat builds marked "Next session" in blue, a missing letter in amber, each with a button that copies what to type ("Build the backlog.", "Build Batch B."); stuck items and the Build order page show their batch too.
### Internal
- e2e: the marquee test measures the page again after it scrolls, since the new Sessions box sits above the lanes

## 2026-11-24
- Stuck: an item that only waits for other items goes back in the plan by itself; one that asks you something waits for your answer (v1.22.0)
  "Ready to go again" now says these go back in the plan at the next build (or press Unstick); a stuck line with a question stays in "Needs your answer" even after everything it names has shipped.
- BL-24 — A clearer Stuck section (v1.21.0) (took 7 min, suite 0.7 min)
  Stuck now has three groups, "Ready to go again", "Still waiting" and "Needs your answer"; each card shows a green ✓ / amber ⏳ "Waits for:" list, and "Unstick" opens the answer box already filled in.
### Internal
- CI: after a push the live site gets only the 3 @smoke tests (was every live e2e), and the wait for the new version checks every 30 s (was 10 s); new "Vercel requests are a budget" rule in CLAUDE.md
- docs: new "Blocked" rule in CLAUDE.md: a Blocked line that only waits for other items unblocks itself at the next build; a question needs a "?" and still waits for the owner

## 2026-11-21
- BL-23 — Build order: what to build first, across every repo (v1.20.0) (took 9 min, suite 0.5 min)
  A new "Build order" page in the header lists every planned item in rounds: round 1 "Build these now", round 2 "Build these after round 1", and so on, then "Needs you" and "Waiting for your go"; "Copy order" copies the rounds as text.
- BL-22 — "Paywall" as a sixth reason an idea isn't planned (v1.19.0) (took 3 min, suite 0.5 min)
  The Ideas page has a new group "Paywall" ("Needs something that costs money."), right after "Waiting on something", and the reason picker offers it.
- BL-21 — Stuck items say when the thing they wait for has shipped (v1.18.0) (took 7 min, suite 0.6 min)
  A stuck item whose `Blocked:` line names another item (like HT-1) now says "HT-1 has shipped (halftime-timer, <day>): this can be unblocked" in green and moves to the top of Stuck; the Stuck number says how many can be unblocked.
- BL-20 — Searching a feature code explains it at the top (v1.17.0) (took 9 min, suite 0.6 min)
  Typing a code like "CK-17" (or "ck17", "demo I-2", "U-1") in search shows a box above the results with its title, project, state, its one-sentence summary and a link to where it is written on GitHub; an unknown code says "No feature has the code CK-999".
### Internal
- test: the live check accepts "· N can be unblocked" after the Stuck number (it failed on the live site once BL-21 found one)
- test: the unassigned-ideas test no longer reads the real `UNASSIGNED_IDEAS.md` (it failed on main once U-1 and U-2 were added)

## 2026-11-20
- BL-19 — Shared layout: pinned header menu, chips instead of dropdowns (v1.16.0) (took 13 min, suite 0.6 min)
  A header that stays at the top of every page (back / forward, a breadcrumb whose parts jump to their neighbours, "Go anywhere" on Ctrl+K) with four places under it (Home · Projects · Ideas · Built); under it the project chips (What) and, on Projects, the order switches (How) replace the sort dropdown, and every choice is in the address.

## 2026-11-19
- Fix: a selection cleared right after a drag could come back (v1.15.1)
  Clicking empty space (or Esc) just after drawing a selection box now always clears it.
- BL-13 — Marquee selection on the board (v1.15.0) (took 3 min, suite 0.4 min)
  Drag a box over items on the home page to select them (Shift or Ctrl adds more); a bar shows how many are selected with Copy (or Ctrl+C) and Clear, and Esc clears.
- BL-18 — Done: what's new since your last visit (v1.14.0) (took 3 min, suite 0.4 min)
  The Done box says how many things were built since you last looked, one row per project (click to see each item and what changed); Mark all seen clears it, and the Done number turns green while there is something new.
- BL-17 — Ideas grouped by why they're not planned (v1.13.0) (took 4 min, suite 0.4 min)
  The Ideas page and the home Ideas box group ideas into Needs your decision, Waiting on something, Too big, Not important yet, No reason yet and Maybe never (folded); dates and notes sit small under each idea, and after unlocking each idea has a reason dropdown.
- BL-16 — Stuck items: show the question and answer it from the site (v1.12.0) (took 4 min, suite 0.4 min)
  Each stuck item shows its question in red (with its date); after unlocking as owner, Answer opens a box and Save writes the answer into that repo's backlog, so the item leaves Stuck.
- BL-15 — Cards anyone can read: plain sentence first, project name instead of a dot (v1.11.0) (took 3 min, suite 0.4 min)
  Each item shows its project's name and its one-sentence summary first, with the ID small at the right; specs without a summary show their title with a "no summary yet" tag.
- BL-14 — Home page: five lanes in plain words, with a number strip on top (v1.10.0) (took 8 min, suite 0.4 min)
  The home page is now five boxes (Stuck – needs you, Will be built next, Waiting for your OK, Ideas, Done) with big clickable numbers on top, bigger project chips, and buttons named Give OK and Plan it.
- Fix: the site failed to load after v1.9.0 (v1.9.1)
  The project list loads again; v1.9.0's server code had an import that works in tests but not on Vercel.
- BL-11 — One-click moves: idea → Next (Ideas page), Next → Now (board) (v1.9.0) (took 8 min, suite 0.4 min)
  After unlocking with the owner password (Owner, top right), each idea has "→ Next" (unassigned ones pick a repo first) and each Next item "→ Now"; each click is one commit to that repo on GitHub.
- BL-12 — Board redesign: ideas off the board, Now first, readable titles (v1.8.0) (took 5 min, suite 0.4 min)
  The board is now Now, Next and Built stacked full width with no ideas on it; titles wrap in full, repos are colour dots, and Built is one line of per-repo counts until you click it.
- BL-9 — Board home page: Later → Next → Now → Built, across all repos (v1.7.0) (took 6 min, suite 0.3 min)
  The home page is now one board of every repo's ideas, held, ready and last-7-days built items, one line each (click to open), with Blocked badges, counts, project filter chips and an All built page; the project page and All repos view are gone.
- BL-10 — Compact project cards (v1.7.0)
  Each card's details are one line (version · devices · pushed · built, then live site and repo links); suite time and estimates are in the card's tooltip.
### Internal
- CI: the live check waits for this version or a newer one (pushes in a row made it fail when a later push deployed first)
- Logo e2e test waits for the image to load instead of reading it once (it failed on the live site when the logo loaded slowly)

## 2026-11-18
- BL-8 — Time estimates: build time and local test suite time (v1.6.0) (took 4 min, suite 0.5 min)
  Planned cards show their estimate (build and suite), built items their measured time, each project card its last and longest suite run, and Planned shows a total per repo and across all repos.
- BL-7 — Ideas page: every repo's ideas in one place, plus ideas with no repo (v1.5.0)
  A new Ideas tab lists every repo's ideas grouped by repo, each with a copy button, after an Unassigned group read from the new UNASSIGNED_IDEAS.md; search finds those too.
- BL-6 — Browser tab title follows the page (v1.4.0)
  The tab title says what's open: "backlogkit · calendarkit backlog" on a project page, "backlogkit · All repos", "backlogkit · Projects", or the search.
- BL-5 — Real logo (v1.3.0)
  A backlogkit logo (a ticked list) sits beside the name in the header and is the browser tab's icon.

## 2026-11-17
- BL-4 — Sort the project cards (v1.2.0)
  A Sort dropdown above the cards orders each group by backlog changed, last change, created or name (either direction; default backlog changed, newest first), remembered in this browser; each card shows its Backlog changed date.
- BL-3 — Copy buttons: one per feature, one for the whole backlog (v1.1.0)
  Every planned and built item has a small copy icon beside its title that copies it as Markdown (heading and full text), and Planned has one that copies the whole backlog; the icon turns into a checkmark for a moment.
- BL-2 — Move the all-repos built list here from gauntlet (v1.0.0)
  ALL_BUILT.md and the new ALL_BACKLOG.md (every repo's planned items) are now rebuilt here daily from every repo on GitHub; the all-built workflow can also be run by hand from the Actions tab.
- BL-1 — The site: all projects, their backlogs, built lists and ideas in one place (v1.0.0)
  One card per project (description, links, status, devices, last push, version, counts), a page per project with Planned and Built side by side and Ideas folded, an All repos view and search across every item.
