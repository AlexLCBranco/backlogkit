# Reports — backlogkit

Claude Code's end-of-run reports, newest first (rules: CLAUDE.md, "Feature backlog, built list and ideas").

## 2027-01-01 — Batch A: BL-91

**Built** (v1.83.0): BL-91. Every page fits the 1280 x 1024 monitor, half of the big screen (960) and half of the small one (640): nothing sideways,
nothing cut or on top of something else, the header two lines. CalendarKit's CK-201 had shipped (v1.235.0), so its rules were followed.
**Pictures** (made-up test data): every page at 1280 x 890 in `docs/design/bl91-1280x890.png`, at 640 in `docs/design/bl91-640x870.png`.
**What each page drops** (whole table: `docs/NARROW.md`): at 1280 only empty space. At 960 the project's name on each item of a batch (the heading has it),
the second "built" on a run list line, and what a batch frees in "Run these" (click the row). At 640 also the bars of batches that are not being built, the version of
a built run list line (hover), the time in "Run these" (click), and the tab names go under their icons.
**Claude Code's choices, not in the spec:** under 1540 px the version has a thin strip of its own at the bottom, so it covers nothing. Sentences still take as
many lines as they need; only a row's buttons and labels stay on one row. No public version exists, so phones were not walked.
**Tests:** 679 unit + 178 Playwright passed, 3 skipped (the live-site ones), 6.3 min. 26 are new; the 6 of them tried on the old site all failed there.
**Blocked / ideas added:** none. **To test by hand:** nothing. **Still waiting:** no batch; BL-56 is on hold until the owner says "go".

## 2026-12-30 — Runner page: the two Start button gaps

**Built** (v1.82.1): the two gaps named in the report of BL-90, on the owner's word. When the runner has said nothing for too long, the Runner page
now has the "Start the runner" button next to "start it again". After a cut-off, and before the first run ever, it looks like a button, not like text.
**Tests:** 679 unit + 152 Playwright passed, 3 skipped (the live-site ones), 5.2 min. Both new checks failed on the old code.
**Blocked / ideas added:** none. **To test by hand:** nothing. **Still waiting:** no batch; BL-56 is on hold until the owner says "go".

## 2026-12-30 — Batch A: BL-90

**Built** (v1.82.0): BL-90. While the site thinks a run is going, the Run list box and the Runner page keep a smaller "Start the runner" button, with
"PC went off or the window was closed? Start it again. If a run is still going, nothing happens." No button when it is not set up on the PC.
**Good to know:** two old gaps on the Runner page, left alone because the item says those cases stay as they are. After about 25 min without word
the page says "start it again" but has no button there (the Run list box has one). After a cut-off its button looks like plain text.
On a 1366×768 screen the top batch box does not fit on the first screen while a run is going; it did not before either, now it is 22 px lower.
**Claude Code's choices, not in the spec:** with an empty run list the button is grey and says "The run list is empty.", as it does today.
**Tests:** 679 unit + 152 Playwright passed, 3 skipped (the live-site ones), 5.4 min.
**Blocked / ideas added:** none. **To test by hand:** nothing. **Still waiting:** no batch; BL-56 is on hold until the owner says "go".

## 2026-12-30 — Batch C: BL-89

**Built** (v1.81.0): BL-89. Right under the bar the Runner page says in large type "Should end around 04:40 · about 6 h 10 min left (a guess)",
always while a run is going. A batch with no estimate counts as its repo's usual, or is named as not counted. A finished run says when it ended.
**Good to know:** BUILT.md's "took N min" is per item, not per batch. So a batch of 3 items with no estimate counts as one item's time: too short.
The first guess is worked out from the guesses in the runner's report. If a batch's items changed during the run, it uses that batch's newer guess.
**Claude Code's choices, not in the spec:** the full-check waits are shared over all batches that had their session, also those that did not wait.
With no word from the runner for too long, or after a cut-off, there is still no end time.
**Tests:** 679 unit + 149 Playwright passed, 3 skipped (the live-site ones), 5.6 min.
**Blocked / ideas added:** none. **To test by hand:** nothing. **Still waiting:** no batch; BL-56 is on hold until the owner says "go".

## 2026-12-30 — Batch B: BL-88

**Built** (v1.80.0): BL-88. "Public vs private" has one table per project: a row per feature, a Private and a Public column, filters with counts, and a
"⋯" on each row in place of "change this". A click saves the wish as an idea, with Undo, and marks the row "asked 28 Dec".
**Good to know:** all of calendarkit's rows are under "Other" for now. Its SITES.md does not carry the ids; they are only in its code. BacklogKit now
reads an id at the end of a line, like "- Live scores [id: slate-live]". calendarkit's `npm run sites` has to write them.
**Claude Code's choices, not in the spec:** that way of writing the id. A "different" line is split into each site's words only when it is written
like "The name: A on the private site, B on the public one"; if not, the whole line stays and both cells say "not the same" (1 of calendarkit's 10).
Planned rows are counted in the filters. A "different" row and a planned public one offer only "Make it private only" and "Something else…".
**Tests:** 673 unit + 148 Playwright passed, 3 skipped (the live-site ones), 5.4 min. The first unit run failed on a mistake in a new test (a
missing "await"); fixed, and the whole unit suite ran again.
GitHub's own run then failed on one new check (every row the same height): the longest line wraps with Linux's fonts. The check now skips that line.
**Blocked / ideas added:** none. **To test by hand:** nothing. **Still waiting:** Batch C (BL-89).

## 2026-12-30 — Batch A: BL-86, BL-87

**Built:** BL-86 (v1.78.0), "Copy: build every batch" on a project with two or more batches waiting. BL-87 (v1.79.0), a line on the project's box and
the Runner page that shows how far a chain of batches got, for a chat and for the build runner.
**Tried first:** a throwaway repo on the PC with two tiny batches. Two helpers, one after another, each ran the full check (3 min) and pushed. Its
remote was a folder on the PC, not GitHub, and the helpers were started by this session, not by pasting the button's message.
**Claude Code's choices, not in the spec:** the message also names the stuck items it leaves out. The times ("built 12:40") are when GitHub says the
report was saved (one more GitHub request, only for a repo with a chain from the last days). The runner reports no end time per batch, so its pieces
say the version instead. A chain that built all shows that day only, one that left something 7 days. If the runner left work on the PC, the button
copies the sentence that finishes it. A new chain line shows after a reload: the page does not ask for it by itself.
**Other repos:** the chain rule is in CLAUDE.md of the 11 other repos too, and the daily copy check compares it.
**Tests:** 662 unit + 147 Playwright passed, 3 skipped (the live-site ones), 6.1 min; waited 2 min for bettracker's check.
**Blocked / ideas added:** none. **To test by hand:** nothing. **Still waiting:** Batch B (BL-88), Batch C (BL-89).

## 2026-12-28 — Only stopped batches that really need you are counted

**Done** (v1.77.1), the two places BL-85's report named: "Take off the 2 that can't be built" leaves a stopped batch on the list when the runner
will try it again, and the Runner page says "1 batch stopped and needs you" only for one that asks you something or left work on the PC.
**Good to know:** a stopped batch that is only stuck (it waits for other items) also stays on the list, like every stuck line.
**Tests:** 640 unit + 145 Playwright passed, 3 skipped (the live-site ones), 6.2 min. The three changed tests fail on the old code.
**Blocked / ideas added:** none. **To test by hand:** nothing.

## 2026-12-28 — Batch A: BL-85

**Built** (v1.77.0): BL-85. When the run is over, a stopped batch on the Run list reads "Stopped in the last run (today 02:15) · the runner will
try it again" in grey, on the Run list and the Runner page. "This batch stopped · the run ended here" is in the fold, with the last words.
**Claude Code's choices, not in the spec:** the Run list had no such fold, so a click on the label opens one. An "Answer it" button stands next to a
question. A batch with one item that asks and one that can be built says both, in orange. When the run left work on the PC that is not pushed,
the label says that instead of "will try it again". A run that was cut off keeps its old label.
**Still says the old thing (not in BL-85):** "Take off the 2 that can't be built" also takes stopped batches the runner will try again, and the
Runner page still says "1 batch stopped and needs you" for them.
**Tests:** 640 unit + 145 Playwright passed, 3 skipped (the live-site ones), 6.3 min.
**Blocked / ideas added:** none. **To test by hand:** nothing.

## 2026-12-28 — Batch A: BL-83, BL-84

**Built:** BL-83 (v1.75.0), a batch that changed after you picked it is built as it is now, and the Runner page says what changed. BL-84 (v1.76.0),
a runner session builds what it can and never ends on a question; the batch counts as built, and its line says what was left out and why.
**Why the two batches really stopped:** both for BL-84's reason. The runner already read the items fresh (BL-83's spec thought not): it named
only BT-278 because BT-279 was blocked (it waits for gauntlet GT-145). The session then said, wrongly, that BT-279 was not blocked.
**Good to know:** when every item you picked is already built, the line still counts as built, even if a new item with the same letter came
later: batch letters are used again, so it could be a different batch. Pick it again to build it.
**Claude Code's choices:** a batch built in part that left work on the PC still shows what is not pushed. The daily copy check now also
compares the new rule in CLAUDE.md, which is in the 11 other repos too.
**Tests:** 632 unit + 143 Playwright passed, 3 skipped (the live-site ones), 6.7 min; waited 6 min for rotationkit's check. While building, one
run of the runner's tests was stopped at 10 min: the PC was at 100% with rotationkit's check.
**Blocked / ideas added:** none. **To test by hand:** nothing.

## 2026-12-26 — The build runner's tests split in two files

**Done** (no new version, nothing changes on the site): the build runner's 82 tests are in two files that run side by side, so `npm test` fits in
the full check's 10 minutes again: 5.9 min, was stopped at 10. The test that keeps them away from the real repo now reads both files.
**Tests:** 626 unit + 141 Playwright passed, 3 skipped (the live-site ones). **To test by hand:** nothing.

## 2026-12-26 — Batch A: BL-82

**Built** (v1.74.0): BL-82, the page "Public vs private" in the menu. Per project with two sites: both live versions (red when the public one is
behind, with how many versions), three lists (only private, only public, different on each), and "Coming": what is planned for just one site.
**Claude Code's choices, not in the spec:** "change this" saves the words as a new idea in that project's IDEAS.md, with the line quoted and an
Undo. `"twoSites": true` in projects.json marks calendarkit as having two sites while it has no SITES.md.
**What shows today:** calendarkit only says its list is not written yet, with no versions: both come with calendarkit CK-188, which waited for
this item. rotationkit shows its lists and "could not read the private site's version": its site has no version.json.
**Tests:** 626 unit + 141 Playwright passed, 3 skipped (the live-site ones), 7.3 min. The first full check failed: one test did not know the new
menu page (fixed), and the unit tests were stopped at the 10-minute limit. Nothing hung: the build runner's test file takes about 13 min one
test after another. It passed split in two halves side by side; the repo's own `npm test` still runs it as one.
**Blocked / ideas added:** none. **To test by hand:** nothing.

## 2026-12-25 — Batch A: BL-81

**Built** (v1.73.0): BL-81, the Run list has one chip per repo with its count. ✕ takes all of that repo's batches off in one save; the line
"calendarkit: 11 batches taken off · Undo" stays until the list changes again. A click on the name lights that repo's lines.
**Claude chat's additions, not the owner's words:** "Add all of calendarkit (3)" (part 4) and "Take off the 2 that can't be built" (part 5).
**Good to know:** stuck lines stay with "Take off the 2 that can't be built" (the spec names built, gone and stopped lines only). While the
runner runs, ✕ leaves the lines it is building or has done, like Remove does. The chips sit beside the "If you start the runner now…" sentence
when they fit, so the top batch box stays on the first screen.
**Tests:** 601 unit + 139 Playwright passed, 3 skipped (the live-site ones). Unit and browser tests ran side by side, 8.4 min; waited 11 min for
calendarkit's check.
**Blocked / ideas added:** none. **To test by hand:** nothing.

## 2026-12-23 — Fix: the "side by side" test that failed now and then

**Fixed** (v1.72.1): the test was right, the runner was wrong. Its `git fetch` in a repo's folder overwrote FETCH_HEAD while a session was
pulling there, so that session's `git pull` failed. Measured: 12 failures in 14 rounds with the old fetch, 0 in 13 with the new one. It could also
hit your own chats during a run. The runner now reads the plans into a ref of its own.
**Tests:** 595 unit (one new, it fails on the old code) + 133 Playwright passed, 3 skipped (the live-site ones).
**To test by hand:** nothing.

## 2026-12-23 — Batch A: BL-77, BL-78, BL-79, BL-80

**Built** (v1.72.0):
- BL-77: the full check is a real queue: first come first served, and a session the runner started goes ahead of ones started by hand
  (never ahead of a check that is running). The new `scripts/full-check.mjs` is on GitHub in all 11 other repos; none is on the old copy.
- BL-78: standing in line is not building. The 180-minute limit leaves it out, a second limit (`sessionWaitMinutes`, 180) stops a session
  that only waits, and the Runner page and the Run list say who has the check, the minutes in line and the build time.
- BL-79: a repo skipped for its folder (changes not committed, not on main) is looked at once more at the end of the run.
- BL-80: a stopped batch says what is committed but not pushed and which files are not committed, with the sentence to paste.
  Commit messages show only in the runner's window: the status file is public.

**Tests:** 594 unit + 133 Playwright passed, 3 skipped (the live-site ones). In the 11 other repos no app code changed: only their list check ran,
where they have one, not their full suites.

**Needs your attention:**
- rotationkit's RK-46 (v0.28.0) is still only on this PC: 2 commits not pushed. The queue script went to rotationkit's main meanwhile,
  so that folder must take main in first; until then the runner can't build rotationkit.
- The runner's own test file is slow: run in one go it did not end in 400 s while calendarkit's check was running, so the unit tests ran
  in parts side by side (5 min). A plain `npm test` here may come close to the 10-minute limit.
- BL-79 and BL-80 were partly written while BL-78's tests ran, so their minutes overlap: the whole batch took about 30 min.
- A run or a chat that is already open uses the old copy until it takes main in; an old copy does not stand in line.

**To test by hand:** nothing.
**Still waiting:** nothing in Ready. BL-56 is held until you say "go".

## 2026-12-23 — Batch A: BL-75, BL-76

**Built** (v1.69.0):
- BL-75: a batch that stops on a question comes back once, at the end of the same run, when you answer while the runner is still going.
  The Run list and the Runner page say "Answered during the run · built again" (or "· stopped again"). Only the questions it stopped
  on count: an older question on another item of the batch does not hold it back.
- BL-76: `scripts/full-check.mjs` lets one full check run on the PC at a time; the second one waits and says for whom. It is in
  backlogkit and 11 more repos with one new line in their "Batches" rules: bettracker, boardkit, calendarkit, excalidraw-slideshow,
  footykit, gauntlet, halftime-timer, linkkit, rotationkit, selfchat, statmuse-builder. The daily all-built job goes red when a copy differs.
- Skipped: cartolakit and treekit (dead, retired), rankkit and vennkit (no "Batches" rules there).

**Tests:** 573 unit + 131 Playwright passed, 3 skipped (the live-site ones). The first Playwright run failed almost everywhere: port 4190 was
serving footykit's preview from another session, so the tests opened that site. On a free port (`E2E_PORT=4290`) all passed.
In the 11 other repos no app code changed: only their list check was run, where they have one, not their full suites.

**Needs your attention:** a session that was already open before this push does not know the new rule, so it does not wait its turn yet.
**To test by hand:** nothing.
**Still waiting:** nothing in Ready. BL-56 is held until you say "go".

## 2026-12-22 — Batch A: BL-74

**Built** (backlogkit itself is unchanged, still v1.68.0): in 12 repos, a push that only changes list files starts no Vercel
deployment; any other push starts one, through a GitHub check called "deploy".
- Done: bettracker (v0.221.1), statmuse-builder (v0.51.1), footykit (v0.150.1), halftime-timer (v1.1.1), calendarkit (v1.184.1),
  gauntlet, rotationkit, excalidraw-slideshow, boardkit, linkkit, rankkit, vennkit.
- Skipped: selfchat (you said so), treekit (retired), cartolakit (dead, no Vercel project), project-pp and nextjs-ai-chatbot (old, not
  in projects.json), and the four v0-… Vercel projects (no GitHub repo).
- Extra list files that also start none: GO_PUBLIC.md (statmuse-builder), SITES.md (rotationkit), every .md file (calendarkit, its old
  rule). No repo builds a list file into its site.
- calendarkit: code starts 2 deployments (the private site, and Hoops Calendar's preview), data 1, .md files 0.
  `ignore-build.mjs` is unchanged, and `public-release` still deploys by itself.
- Data jobs in calendarkit and rotationkit now start their own deployment: a push made by a GitHub job starts no other check.
- The live checks of bettracker and calendarkit no longer wait for a version that never comes after a lists-only push
  (calendarkit's went red each time).
- excalidraw-slideshow's CLAUDE.md has the "Batches" text; it, rankkit and vennkit now have a BUILT.md.

**Checked live** (Vercel's list): each change push made exactly one deployment per project that needed it, each lists-only push none.
**Not seen live yet:** the first data push through the new step (rotationkit's and calendarkit's next daily run). The step was
tried with throwaway repos and a stand-in hook: 0 calls with nothing new, 0 after a failed push, 1 after a real one.

**Tests:** all green in bettracker, statmuse-builder, footykit, excalidraw-slideshow, boardkit, halftime-timer and rankkit; vennkit has
only the new test. Not green on this PC (no app code was changed in any of these):
- calendarkit: `ck94` fails, on GitHub's `main` too since before this. One Slate picture test differs by 4 pixels; it passes on GitHub.
- gauntlet: 12 browser tests. It draws with calendarkit 1.170.0 while the site has 1.184, bettracker keeps a new
  `bettracker:views` note, and 2 speed tests were too slow.
- linkkit: the LinkKit + BoardKit bridge test fails 8 steps, the same 8 on the old code.
- rotationkit: one speed test (100.9 ms, limit 100) and one phone test; both pass on GitHub.
Editing rotationkit's two old backfill jobs made them run once more: they found nothing to change.

**Scheduled data pushes (nothing changed):**
- rotationkit: 1 to 3 a day, usually 2. On 7 of the last 14 days one was "nothing new": it only saves the time of the last check. It
  could be none if the page read that file straight from GitHub.
- calendarkit: was 4 a day, now 3: the private site, Hoops Calendar, and one skipped build on `public-release` that still counts.
  That last one could go too, from the next time you publish Hoops Calendar.
- footykit: none already (its data is not in the repo). Both others could be none if their data were kept that way.

**To test by hand:** nothing.
**Still waiting:** nothing in Ready. BL-56 is held until you say "go".

## 2026-12-19 — Batch A: BL-73

**Built** (v1.68.0): each line of the Run list and of the Runner page has an "i" button after its text. It opens what the
batch's items are in a box under that line, and the lines below move down, so nothing is covered.
- One box at a time. A second click, Escape, or moving a line with ▲▼ closes it. It stays open when the page gets news by itself.
- Resting the mouse on a line opens nothing any more.

**Tests:** 555 unit + 131 Playwright passed, 3 skipped (the live-site ones) (8.7 min). The first unit run had one failure: a
build-runner test that this change does not touch took 5.025 s, over its 5 s limit. It had no limit of its own; it now
has 60 s like its neighbours, and the whole unit suite then passed.
**To test by hand:** nothing.
**Still waiting:** nothing in Ready. BL-56 is held until you say "go".

## 2026-12-18 — Batch C: BL-72

**Built** (v1.67.1): a push to main that only changes list files starts no Vercel deployment; any other push starts one.
Nothing changes on screen.
- Vercel's automatic deployments are off for main. A GitHub check called "deploy" looks at what the push changed and, unless
  it is only lists, asks Vercel for one deployment through a Deploy Hook. If it can't tell what changed, it deploys.
- Proved before building: a hook on `runner-state` (automatic deployments already off there) did create a deployment. That
  one test build failed, only because that branch has no app in it. The test hook is removed.
- The hook's address is in the GitHub secret `VERCEL_DEPLOY_HOOK`, never in the repo.
- If the "deploy" check is red, that push is not live. By hand: GitHub → Actions → deploy → Run workflow. If that is broken
  too: Vercel → backlogkit → Settings → Git → Deploy Hooks, copy the address, and send it a POST.
- The hook always builds the newest commit on main, so after two quick pushes both deployments can show the newer one.

**Tests:** 555 unit + 128 Playwright passed, 3 skipped (the live-site ones) (8 min in two parts). The first full run was
stopped at the 10-minute limit: another session had footykit open on port 4190, so the browser tests opened the wrong app,
and the PC was busy. On a free port they all passed.
**Checked live:** the code push made exactly one production deployment, started by the "deploy" check, and v1.67.1 went
live. This line was then saved in a push of its own that only changes this file, to check that such a push makes none.
**To test by hand:** nothing now; after a real day, a look at Vercel's Deployments list ("Backlog:" commits should have no line).
**Still waiting:** nothing in Ready.

## 2026-12-18 — Batch A: BL-70

**Built** (v1.67.0): in an answer box, Enter sends the answer, and the button says "Send" instead of "Save".
- Shift+Enter makes a new line. Enter on an empty box says "Type an answer first."
- While an answer is sending, a second Enter does nothing. A key held down sends only once.
- The same box opens after "Unstick", so it works there too.
- Esc did not close the box before, so it still does not; "Cancel" does.
- New lines are for typing only: the saved answer is put on one line in the repo's list, as before.

**Tests:** full local suite: 550 unit + 128 Playwright passed, 3 skipped (the live-site ones) (6.8 min). The new test fails on the old code.
**GitHub's check failed on the first push**, not because of BL-70: 5 older Run list tests used the real clock, and the
push landed just after midnight on GitHub's machine, so "23:59" was rightly "yesterday 23:59". Those tests now use a fixed
clock; the old ones were seen failing at that hour and the new ones passing.
**To test by hand:** nothing.
**Still waiting:** Batch C (BL-72).

## 2026-12-18 — Batch B: BL-71

**Built** (v1.66.1): the runner's and the site's saves of the Run list, the PC check and the run status no longer create
Vercel deployments. Nothing changes on screen.
- The three files moved from `main` to their own branch, `runner-state`, where Vercel's deployments are turned off.
- Checked before building on it: Vercel's docs don't say whether a turned-off branch creates no deployment at all, so
  the branch was pushed for real. Vercel put no status on that push and lists no deployment for it; every push to
  main gets a status, also the ones it refuses.
- Why 8 "Runner status" commits were built instead of skipped: Vercel clones only the newest 10 commits. After about 10
  status saves in a row the last deployed commit is no longer in that copy, so the skip script can't compare and builds
  to be safe (the one at 05:20 came after a plan change that was not deployed yet, so that build was right). Status saves
  no longer reach that script. Plan saves to main can still hit it.
- If the branch is ever deleted, the runner makes it again at its next start; the site says so in one sentence.
- The runner on the PC runs from this repo's folder, which has the new code.

**Tests:** full local suite: 550 unit + 127 Playwright passed (6.7 min).
**Checked on the real thing after it went live:** the runner's PC check saved to `runner-state`; Vercel made no deployment
for it, while the code push minutes before got one. The old copies were then taken off main, in a second push, so the
site never went blank while the new version was on its way.
**Not tested automatically:** a whole real run (it saves the same way as the PC check).

## 2026-12-18 — Batch S: BL-68, BL-69

**Built** (v1.65.0, v1.66.0): resting the mouse on a batch's line shows what its items are.
- BL-68, Run list: a small box right by the line lists each item: "AL-1 — title" and its plain sentence, or a dash when
  it has none. A shipped one says "built already" with its title, one in no list says "not in the plan any more".
  It also opens with the keyboard, closes when the mouse leaves, and asks GitHub and Vercel for nothing.
- BL-69, Runner page: the same box on every line (built, building, waiting, stopped, skipped).
- Shown: the IDs the line names. A stuck item of the batch that the line leaves out is not in the box either.
- Added beyond the spec: if a project's lists could not be read, the box says "can't read <repo>'s lists right now",
  so it never wrongly says "not in the plan any more". Esc also closes the box.

**Tests:** all automated. Full local suite: 547 unit + 127 Playwright passed (6.3 min). The first unit run was cut off by
a time limit set too short (280 s); the second, with 10 minutes, passed.
**Not tested automatically:** nothing.

## 2026-12-17 — Batch R: BL-67

**Built** (v1.64.0): BL-67. A batch that stopped no longer reads as "the runner stopped":
- The Runner page row and the Run list box mark say "This batch stopped · the runner went on to the next one", or
  "This batch stopped · the run ended here" when nothing came after it. The top line keeps meaning the whole run.
- The runner now writes its BUILT.md check into the batch's status line ("[not built: FK-134; built: FK-135]"), and
  the row says "Not built: FK-134. Built: FK-135." An old status file (like tonight's) shows no such sentence.
- For each ID not built: its Blocked question with "Answer it ›" (opens Home at its card under Answer these), or
  "No question found. Read the report ›" linking to that repo's REPORTS.md.
- The session's last words sit in a closed fold, as plain text (no **), ending "… (cut short)" when cut.
- Under the count: "1 batch stopped and needs you: footykit Batch M", linking to its row.

**Tests:** all automated (unit, runner with a stand-in claude shipping half a batch, Playwright). Full local suite:
545 unit + 121 Playwright passed (6.6 min).
**Not tested automatically:** nothing.

## 2026-12-17 — Batch Q: BL-66

**Built** (v1.63.0): BL-66. You can always tell whether the build runner is working, stuck or gone:
- The runner now reads Claude's output as it comes (stream-json), so it knows when Claude last did a step. The
  session's final words and the model check are read from the end of that stream, as before.
- While a batch builds, the window prints every 5 min: "Still building gauntlet · Batch R (GT-66): 27 min so far.
  Claude's last step: 40 s ago." After 15 min with no step it prints once: "No step from Claude for 15 min. It may
  be stuck, or running a long test. …" The runner never stops a session for being quiet.
- The window's title (taskbar) shows "Runner: gauntlet · Batch R · 27 min", and "Runner: finished" / "Runner:
  stopped" at the end (build-runner.cmd sets it after the run, from a word the runner leaves in .git).
- Every 10 min during a batch RUNNER_STATUS.md is saved again with "Last sign of life". The Run list box and the
  Runner page show "Building gauntlet · Batch R · 27 min so far · last sign of life 4 min ago." and say it is the
  runner's last report, not a live view. "No word from the runner since …" now shows after 25 min with no report;
  an old status file still waits 190 min, as before.

**Tests:** all automated: a stand-in claude that streams steps then goes quiet (5-min line, one warning, title,
not stopped, status saves with the last sign of life, final words and model from the stream), the usage limit
leaving "Runner: stopped", the status file round trip, and page tests for both pages (new line, 25-min "No word",
old file as before). Full local suite: 539 unit + 120 Playwright passed (6.5 min).
**Not tested automatically:** the real window title on your PC (Windows sets it; the tests check the text the
runner gives it). You will see it on the next run.
**Blocked:** none. **Ideas added:** none. **Batches still waiting:** Batch R (BL-67).

## 2026-12-17 — Batch P: BL-65

**Built** (v1.62.0): BL-65. After a power cut (or the runner's window closed by hand), starting the runner again
goes on where it stopped:
- Locks now hold the process id and when the PC was started. A lock that is empty (the old kind), whose process
  is gone, or that was made before the PC's last start is removed, with "Removed a lock left by a run that was
  cut off: <repo>". A lock of a live process still blocks.
- A run of the Run list that finds RUNNER_STATUS.md on main still saying "running" first saves it as "cut off"
  (its building line "cut off", its waiting lines "not reached"). The Run list box and the Runner page say "The
  last run was cut off at <time> (the PC went off or the runner was closed) while building <repo> Batch X. Start
  the runner to go on." with the Start button.
- The cut-off batch is built again in a NEW session, in its folder as it is (no pull, not refused for changes not
  committed or its branch), told first what to check (git status, git log, keep unpushed commits, read before
  deleting). Its line in the window, the summary and the status says "continued after a cut-off". The rest of the
  Run list follows as usual; other dirty folders are still skipped (BL-64). Not on the Run list any more → nothing
  special, and the summary says why. The runner still never commits, stashes or deletes.

**Tests:** all automated: runner unit tests with throwaway repos (left-over locks, live lock, status saved as cut
off first, cut-off batch built with no pull, other dirty repo skipped, batch no longer listed), page tests for both
pages. Full local suite: 531 unit + 118 Playwright passed.
**Blocked:** none. **Ideas added:** none.
**Test by hand:** nothing required. The real power-cut case can only be seen the next time it happens.
**Batches still waiting:** none in Ready.

## 2026-12-17 — Batch O: BL-64

**Built** (v1.61.0): BL-64. A run list with one repo whose folder is not ready (changes not committed, not on
main, no folder in the config) no longer ends with "Nothing started": only that repo's batches are skipped, as
"skipped: statmuse-builder: the folder has changes that are not committed", and every other batch is built in its
order. For changes not committed the runner prints the files (git's own status lines, at most 15, then "and N
more") in the window, under each skipped line of the summary, and in RUNNER_CHECK.md, so the Run list box shows
them under its warning. The summary's last line says what to do for each skipped repo. If every batch is skipped
it still says "Nothing started". The runner still never commits, stashes or deletes anything. --dry-run says
"would be skipped" for those entries.
**Tests:** 519 unit and 114 local end-to-end tests pass (suite 4.6 min). **Blocked:** none. **Ideas added:** none.
**Test by hand:** nothing. **Batches still waiting:** none (only BL-56, held for your "go").

## 2026-12-17 — Batch A: BL-63

**Built** (v1.60.0): BL-63. A new "Runner" tab, right after Home (also "See the bars ›" in the Run list box), shows
the runner's run: the same sentence as the box, one big bar ("2 of 4 batches done · about 60%"), "About 70 min left ·
should end around 03:40 (a guess)", and one row per batch with its mark, its own bar and its words ("built v1.4.0 ·
took 37 min (guess was 45)", "building · 30 min so far · guess 60 min", "waiting · guess 40 min", stopped / skipped /
not reached with the reason in full). A batch past its guess waits at 95% in yellow with "over the guess by N min".
The runner now writes each line's guess (items' build estimates, middle of a range, plus the suite once) and the real
minutes into RUNNER_STATUS.md at the same four moments. An old file without minutes still reads: the bar then counts
batches only. The page asks for news once a minute while the runner works (the existing ask) and moves the bars by
the clock in between. No run yet: "The runner has not run yet." with the Start button.
**Tests:** 516 unit, 113 e2e passed (3 live-only skipped). Full local suite 3.9 min.
**Blocked:** none. **Ideas added:** none. **Test by hand:** nothing.
**Batches still waiting:** none in Ready (BL-56 is Held).

## 2026-12-16 — Batch B: BL-61, BL-62

**Built** (v1.58.0): BL-61. Next to "Run list" are two folds, closed by default, open or closed remembered in this
browser. "Can be built, not in the list (N)" lists every batch the runner could build that is not on the list, with Add
(the site's one-vocabulary rule forbids "Ready" as a label, so the owner's "Ready, not in the list" is worded this way).
"Will come unstuck (N)" lists every stuck item whose Blocked line asks nothing and waits only for things that are built
or that a line of the list builds ("beta BE-2 · waits for AL-1 · built by line 1 of this list"). It warns, with a
one-click fix and Undo, when the item's batch is above that line or not on the list. A quiet link counts the other
stuck items and goes to Stuck. A stuck line that a line above it frees says "⏳ stuck now; free once line N is built",
and "If you start the runner now…" counts it. The greyed "Add every batch" button says why in its tooltip. No new requests.
**Built** (v1.59.0): BL-62. The runner saves `RUNNER_STATUS.md` to main when a run starts, when a batch's session starts,
when a batch ends (built / stopped / skipped) and when the run ends. It holds names, IDs, versions and times only, and
anything in a session's last line that looks like a path becomes "(a path)". A failed push is one line and the run goes
on. A commit that only changes that file does not redeploy the site or run CI. The box says "The runner is working:
batch 3 of 11 · … Last report …" in place of "If you start…" and Start. Each line shows ✓ / ▶ / ■ / –, and the line
being built and the ones done can't be moved. "No word from the runner since …" brings Start back, and an ended run is
one line with Hide. While the runner is working, the page asks for news once a minute and never while the tab is
hidden: at most 60 requests an hour per open tab. It takes only the status and the PC check from the answer.
**Stale "PC not ready" (2026-12-16 00:12):** it was the cache, not a fault in the code, but the cache ran longer than
"one minute". `/api/projects` sent `stale-while-revalidate=300`, so after a quiet spell the first visit could get a copy
about 6 min old. The page also never asked again after it opened. Now it is `=60` (at most ~2 min), and the page asks
again while the runner works.
**Tests:** 505 unit and 104 e2e tests passed. The full local suite took ~4.7 min.
**Blocked:** none. **Ideas added:** none. **Test by hand:** nothing.
**Batches still waiting:** none in Ready. BL-56 is Held.

## 2026-12-16 — Batch A: BL-60

**Built** (v1.57.0): BL-60. Each repo's `SITES.md` is read with the other list files (one more GitHub read per repo on
the server, no new request from the page). The card shows "Private ↗ · Public ↗" ("not live yet" as grey text), a fold
"What only the private one has (N)" and, when not "nothing", the public one; no file → "One site:" and the projects.json
link; a broken file → "(SITES.md could not be read: line N)". Items get a "Private only" / "Public only" chip, or
"Sites?" when a two-site repo's spec has no (or a wrong) `**Sites:**` line. Built items only get a chip when their line
says it (built lines have no spec, so no "Sites?" there). Each Going public box links to the project's card.
**Fixed after the push:** CI went red. (1) BL-60's "One site:" label made the card's info line wrap into three
lines on Linux fonts: the site links now have a line of their own (v1.57.1). (2) Red since BL-58 (02:22): with a full
Run list the top batch box ended 13 px below a 1366×768 screen on Linux. Tighter spacing in the box (v1.57.2); the test
now keeps 16 px of room on Windows, so this shows up locally first.
**Tests:** 488 unit, 96 e2e passed (3 live-only skipped), suite ~4.5 min (last run, after the fixes).
**Blocked:** none. **Ideas added:** none. **Test by hand:** nothing.
**Batches still waiting:** Batch B (BL-61, BL-62). BL-56 is Held.

## 2026-12-15 — Batch B: BL-58, BL-59

**Built** (v1.55.0): BL-58. Every run, `--dry-run` and the new `scripts\build-runner.cmd --check` save the runner's check of
the PC to `RUNNER_CHECK.md` on main (repo names and fixed reasons only, never a path; pushed without touching the
folder; a failed push is one line and the run goes on). The Run list box shows "PC ready for every repo on the list ·
checked today 21:40", or per repo "PC not ready: <repo>: <reason>", "not checked yet", or the no-check line, with the
check command to copy; older than 24 h turns into "2 days ago" in the warning style. A commit that only changes
`RUNNER_CHECK.md` does not redeploy or run CI.
**Built** (v1.56.0): BL-59. `--install-button` registers `backlogkit-runner:` for this Windows user (no admin, nothing
in the background, no `%1`); `--remove-button` takes it out; both then save the check. The box shows "Start the runner"
only when the check says it is set up (greyed out on an empty list), else a setup line with the command to copy. Only
one run at a time (lock naming the process; a dead one is ignored). The top batch box stays on the first screen.
**Tests:** 475 unit, 96 e2e passed (3 live-only skipped), suite ~4.3 min.
**Blocked:** none. **Ideas added:** none.
**Test by hand:** run `scripts\build-runner.cmd --install-button` once, then click "Start the runner" and choose Open
(the browser's question can't be automated).
**Batches still waiting:** none in Ready. BL-56 is Held.

## 2026-12-15 — Batch A: BL-57

**Built** (v1.54.0): BL-57. The Run list box starts with one sentence, worked out from the same entry views the box and
the runner use: "If you start the runner now it builds nothing: the run list is empty." (with "Add every batch that can
be built" beside it for the owner), "…builds N batches, starting with alpha Batch A. K will be skipped.", or "…builds
nothing: every batch on the list is built or can't be built now." A muted line says a failed batch stops that repo's
later ones and that the site can't see the PC. Every buildable batch not on the list shows "Not on the run list: the
runner will not build it." to everyone. Add all / Clear moved up beside the heading, so the box is no taller than
before; the top batch box stays on the first screen at 1909×898 and 1366×768 (tested).
**Tests:** 456 unit, 87 e2e passed (3 live-only skipped), suite ~3.6 min.
**Blocked:** none. **Ideas added:** none. **Test by hand:** nothing.
**Batches still waiting:** Batch B (BL-58). BL-56 is Held.

## 2026-12-15 — Batch A: BL-55

**Built** (v1.53.0): BL-55. "Will be built next" has a Run list box on top and an "Add to run list" button on every
batch (owner only; backlogkit's own batch is disabled with the reason). The list is saved as `RUN_LIST.md` on main
(`- gauntlet Batch N: GT-60`, `- boardkit BD-9`), comes in the same /api/projects answer (no extra Vercel request), and
a commit that only changes it neither redeploys (vercel.json ignoreCommand) nor runs CI (paths-ignore).
`build-runner.cmd` now reads `RUN_LIST.md` from origin/main and builds exactly those batches in order, each told what
the site's copy button says; built/stuck entries are skipped, a batch that does not ship stops only its repo's later
entries, and backlogkit entries are refused. `--all` keeps the old behaviour in the page's order (default sort:
newest changed plan first). Read as "pick which batches a run builds", not "BacklogKit makes the batches".
**Tests:** 452 unit, 83 e2e, all pass (suite 3.2 min). **Test by hand:** nothing; the first real run will show it.
**Waiting:** nothing in Ready. Held: BL-56 (needs your "go").

## 2026-12-15 — Batch A: BL-54

**Built** (v1.52.0): BL-54. `build-runner.config.json` takes `"model"` and `"effort"` (flags `--model` / `--effort`, checked with
`claude --help` on Claude Code 2.1.347; this PC lists Opus 5.5 as `claude-opus-5-5`; efforts: low, medium, high, xhigh, max).
Set to `claude-opus-5-5` + `medium` in `build-runner.example.json` and in your own config (your 9 repos kept).
Before any session the runner checks them: effort against `claude --help` (Claude Code itself only warns and ignores a
bad effort), model with one tiny no-tools session that says "OK" (a bad model is refused at no cost; a good one costs one
short reply per run). A refusal stops the run with one sentence. Start lines say "on Opus 5.5, Medium" (no model:
"on this PC's default model"); "session ended" lines name the model from the JSON output's modelUsage, or "model used:
not reported"; a different model gives a "Warning:" line; the summary has a "Models" part. `--dry-run` prints and checks the same.
**Tests:** 9 new runner tests with the stand-in claude (flags set/absent, start line, reported model, Warning, not
reported, refused model, unknown effort, missing flag, refused model stops the CLI before a session, dry run). Real
Claude Code checked by hand-run script: dry run passes on Opus 5.5 Medium, effort "bogus" is refused. Full local suite passes (433 unit, 77 e2e).
**Batches still waiting:** none (Ready is empty).

## 2026-12-15 — Batch A: BL-53

**Built** (v1.51.0): BL-53. The Going public page starts with "Waiting on you: n steps across m sites"; each site shows
"Waiting on you (n)" first, then "Build steps (n)", file order kept. A step ending in `[notes: <heading>]` gets a
"Why / details" fold with that one notes section; a heading not in the file shows "(notes section not found: ...)".
The format is in the header of lib/go-public.mjs and in CLAUDE.md's "backlogkit formats" (copy it to the other repos' CLAUDE.md when convenient).
**Tests:** 7 new unit tests (tag cut, missing heading, untagged step unchanged, tag mid-step left alone, order, counts,
the page) and the e2e test extended (block first, no block without your steps, the fold opens that section only, top
line). Full local suite passes (424 unit, 77 e2e).
**Batches still waiting:** none (Ready is empty).

## 2026-12-15 — Batch A: BL-52

**Built** (v1.50.0): BL-52. scripts/build-runner.cmd (double-click) runs scripts/build-runner.ts. Repo folders go in
build-runner.config.json (not committed; copy build-runner.example.json). Per repo: pull main, work out the top batch with
the site's own code, start a new headless session with the copy button's exact text, then check every ID is in BUILT.md
on main. Stops a repo at the first batch that did not ship (with the session's last words), stops everything at the usage
limit. --dry-run shows what it would build; --parallel runs repos side by side. Sessions run with
--permission-mode auto --permission-prompts none (they approve their own work; anything that would ask is refused).
**Not done:** the real claude was never started by a test. The claude command is not installed on the owner's PC yet;
the runner falls back to the desktop app's own copy (found: 2.1.345), which moves when the app updates.
**Tests:** 13 new tests against throwaway git repos and a stand-in claude (ships → next batch; ships nothing → stops with
the reason; usage limit → everything stops; nothing buildable → ends at once; Blocked note satisfied → built; not on
main / uncommitted changes / second runner refused; side by side). Full local suite passes (416 unit, 77 e2e).
**Batches still waiting:** none (Ready is empty).

## 2026-12-15 — Batch A: BL-51

**Built** (v1.49.0): BL-51. A table row's card shows its Feature cell (or the sentence after "**In short:**" if the row
has one). "**Batch:** A" at the end of the notes cell is its batch, and is taken out of the spec text. A sentence starting
"Blocked:" in the cell is its Blocked note, read like any other (SC-43 waits for bettracker BT-113 and unblocks itself
when that ships). firstSentence also skips "Approved 2026-12-15."-style stamps. Expanded cards no longer repeat the
title when it is the card text.
**Not done:** the batch menu and moves still refuse table rows (as since BL-48): they never set a batch inside a row.
**Tests:** new unit tests on selfchat's real file of 2026-12-15 (names, batches A/A/B/C, SC-43 blocked, copy text names
SC-40 and SC-41, In short in a row, no batch, "### " items unchanged); one new e2e (no card says only "Approved" and a
date). Full local suite passes (403 unit, 77 e2e).
**Batches still waiting:** none (Ready is empty).

## 2026-12-15 — Batch G: BL-50

**Built** (v1.48.0): BL-50. Home opens on the real "Will be built next" section (batch boxes, copy buttons, "Next
session"), right under the search box. "Your turn" on top is one line ("3 questions for you · 2 chats to run" + "Show them ↓"),
and is gone when there is nothing; the whole "Your turn" box and the numbers line are under the section. BL-45's one-line
list is removed. The lane is first in search results too, so the lane order is the same everywhere.

**Tests:** new e2e at 1909×898 (1920×1080 with bookmarks bar) and 1366×768, with 0 and 3 questions: heading and the whole
top batch box with its copy button on screen, no scroll; no line and no empty band when nothing waits; old list gone.
Full local suite passes (395 unit, 76 e2e).
**Batches still waiting:** none (Ready is empty).

## 2026-12-15 — Batch F: BL-49

**Built** (v1.47.0): BL-49. After every move that writes (all of /api/move), the server reads the branch again
(up to 3 reads in 1 s). If it is not the new commit, or any write step fails (like a 403), the answer is an error with no
lists: "Not saved: GitHub still has the old order. Nothing changed. Try again. (Why: ...)", worded per action. The page
keeps the old order and copy text, shows the line in red with no Undo, and also refuses an "ok" answer with no lists.

**Cause: not found.** Vercel keeps runtime logs under an hour on the free plan, so the 2026-12-15 /api/move logs are
gone. rotationkit: default branch is main, not archived, no branch protection or rulesets. Whether GITHUB_WRITE_TOKEN
can write to rotationkit was not checked: that needs the secret out of Vercel. A local fake GitHub showed the gap
(update answers 200, head unchanged → the old code answered ok); now it is a red error.

**Tests:** 3 new API tests and 1 e2e test (they fail on the old code). Full local suite passes (402 unit, 73 e2e).
**Batches still waiting:** none (Ready is empty).

## 2026-12-14 — Fix: daily lists check

**Fixed** (v1.46.1): headings outside Ready and Held (selfchat's "SC-22 spec" notes: Design, Batches, Tests...) were
counted as planned items with no ID, so the daily all-built check failed every day. They are now left out of the
check, the card counts and ALL_BACKLOG.md. Tests: 2 new (fail on the old code); suite 399 unit, 72 e2e passed.
Still open: linkkit LK-1 is in no list (a fix in linkkit's own lists).

## 2026-12-14 — Batch E: BL-48

**Built**
- BL-48 — SelfChat's planned items show up (v1.46.0). Confirmed first: before this, BacklogKit read only `### ID — title`
  headings, so selfchat's table rows (SC-29 to SC-37) were silently skipped.
  - Table rows whose first cell is an ID are items: ID, title, notes. With no "In short" line, the first sentence of the
    notes that is not the owner's quote ("Owner, 2026-12-10: "sure".") is used.
  - Sections: selfchat's "Next" and "Approved" count as Ready; "Candidate" (waits for the owner's approval, per that
    file) counts as Held, like "Waiting for your OK". "Next" holds only status notes today, so it shows nothing.
  - selfchat's file is never changed: batch moves, answers and "plan this idea" refuse with a plain sentence, and the
    batch button is hidden on those items. Search links go to the file (a table row has no heading to jump to).
  - List health: an ID written where an item starts (heading, table row, "- ID — " line) that is not read as an item,
    not built and not dropped is now a problem with a fix to paste. Checked on all 12 repos: no false alarms.
- Tests: unit on the saved real selfchat file (SC-29 to SC-37), the new health check (fires on the old reader and on
  unread shapes), moves refuse; e2e: searching "SC-36" shows its box. Suite: 397 unit, 72 e2e passed.

**Blocked:** nothing. **Ideas added:** none. **Batches still waiting:** none (Ready is empty).
**To test by hand:** nothing.

## 2026-12-13 — Batch D: BL-47

**Built**
- BL-47 — A "Going public" page (v1.45.0): new "Going public" tab (before Graveyard), address `#/public`.
  - Reads `GO_PUBLIC.md` from each repo's main. One box per project: repo, public name, status line, "N steps left"
    or "Ready to post", open steps in file order each starting with "You" / "Claude chat" / "Claude Code", then
    "Done (n)" and "Notes" folded. No file → not on the page; no `## Steps` → "This file has no steps list."
  - Dead projects are not on it. "Your turn" is unchanged by open Owner steps. Read only.
- Tests: unit (parser on the real statmuse-builder file, no-steps file, notes after steps; the page; "Your turn"
  unchanged); Playwright (header link, counts, order, folded done steps, dead project hidden).

**Blocked:** nothing. **Ideas added:** none. **Batches still waiting:** none (Ready is empty).
**To test by hand:** nothing.

## 2026-12-11 — Batch A: BL-45, BL-46

**Built**
- BL-45 — Home: "Will be built next" shows on the first screen (v1.43.0, fix v1.43.1).
  - "Your turn" is small: no questions is one line ("Answer these: No questions for you."); each "Run these" row is one
    line, its reason cut short at the end (whole sentence on hover); the help sentences are ⓘ hovers.
  - New "Will be built next" list right under it: Build order's first round (items that wait for nothing unbuilt), in
    that order, one line each (project, ID, title, batch). It follows the project chips. A click on the ID searches it.
  - It shows as many rows as fit in the window; the rest are behind "+ n more" (a click shows them all here).
  - The six tiles are one thin line under the list; "Last sessions" stays last.
- BL-46 — The name is written "BacklogKit" (v1.44.0): tab titles, index.html, the logo's hover, the copied
  "BacklogKit says …" text, one list-health sentence. The repo "backlogkit" keeps its name in lists and chips;
  storage keys and the commit messages the site writes in repos ("backlogkit: …") are unchanged.
- Tests: unit for the list (equal to Build order's round 1, chips, fit maths) and the name; Playwright at 1909×898
  (9 items all on screen; with 3 questions the list still starts on screen, "+ n more" works).

**Blocked:** nothing. **Ideas added:** none. **Batches still waiting:** none (Ready is empty).
**To test by hand:** nothing.

## 2026-12-09 — Batch A: BL-44

**Built**
- BL-44 — Graveyard: dead projects leave every page (v1.42.0).
  - `projects.json`: cartolakit is `dead`, with `killedBy` and `diedOn`; the `_note` lists `dead`.
  - Every page, the header, the project chips, Go anywhere and every check on Home use the data without dead projects.
  - New last tab "Graveyard" (`#/graveyard`): one tombstone per dead project; a click shows its lists, read only.
  - Searching CT-3 still shows the code box, plus "cartolakit is in the Graveyard." linking there. A code that a
    living project also has (like I-1) shows only the living one.
  - The header now has six tabs (NAV_PATTERN.md says at most 5); the spec asked for the Graveyard last, so it is the sixth.
- Tests: the dead project is on none of the five pages, the menus or Go anywhere; the Graveyard, its empty page,
  dashes, read-only lists; the search line (unit + Playwright).

**Blocked:** nothing. **Ideas added:** none. **Batches still waiting:** none (Ready is empty).
**To test by hand:** nothing.

## 2026-12-08 — Batch A: BL-43

**Built**
- BL-43 — "No batch yet · built alone" says what it means (v1.41.0).
  - Heading: "Not in a batch yet · gets its own session", with the line "Nobody picked a batch for this one. Pick one with the
    button on the right, or leave it and it is built by itself." under it. Button: "Pick a batch ▾".
  - Move messages: "<ID> is now on its own (not in a batch)." and "<ID> is already on its own (not in a batch)."
  - The spec gave no words for five more places, so they follow the same words (say if you want others): the top-batch label
    "Not in a batch yet · BT-90", the Build order tag "Not in a batch yet", the menu choice "On its own (not in a batch)",
    search's "Planned · not in a batch", and "DM-5 (on its own) is now 3rd." in the order messages and warnings.
  - The copied build text still says "(no batch)", as the spec asks.
- Tests: the old words are in no file the site is built from and on no page; heading, line, button, both move messages.

**Blocked:** nothing. **Ideas added:** none. **Batches still waiting:** none (Ready is empty).
**To test by hand:** nothing.

## 2026-12-08 — Fix: number tiles on a phone, CI green again (v1.40.1)

- Cause: the "three tiles per row on small screens" rule in `src/styles.css` came before the six-per-row rule, so it never
  applied. At 390 px all six tiles were in one row with 5 px to spare on Windows; CI's Linux fonts are wider, so "Done" stuck out
  22 px and `e2e/nav.spec.ts` ("390 px wide … no sideways scroll") failed on every push since BL-34 added the sixth tile
  (2026-12-06). A red test job also made CI skip its live smoke job.
- Fix: the small-screen rule now comes after, so a phone shows three tiles per row.
- Test: a new e2e test checks three per row at 390 px, and no sideways scroll on any page with wider letters (stands in for
  other fonts). It fails on the old styles.
- To test by hand: nothing.

## 2026-12-08 — Batch A: BL-42

**Built**
- BL-42 — "Answer these" shows the question, and only real questions (v1.40.0).
  - Why BT-46 was there: its `Blocked:` note was read past the blank line into the spec text under it, and that text has a web
    address with a "?" in it (`/?date=`), which counted as a question. Now a blank line ends the note, and only a "?" that ends a
    word counts.
  - Why GT-24 showed no question: a note that names an item (GT-25) showed only "Waits for". Now every row under "Answer these"
    says "Asks you 3 things" and lists each question word for word, one per line, each with its own Answer button. Saving one
    answer cuts that question from the `Blocked:` line and writes its own `**Answered**` line; the others stay open, no reload.
  - A Held item that asks nothing and whose waits have all shipped gets its own row under "Run these", right after its
    project's batch row: "BT-46 alone", the button "Build BT-46.", and "Everything it waited for is built: gauntlet GT-23".
  - Every row under "Run these" says why it is there ("First in this project's plan").
- Tests: 23 new unit and UI tests and 2 e2e tests on the two rows of the screenshot; they fail on the old code
  ("Answer these (2)"). Full local suite: 354 unit, 65 e2e, 0.9 min.

**My own calls (say if you want them different)**
- A `Blocked:` line with no "?" that names no item (like "the owner picks a colour.") stays under "Answer these", shown whole,
  with "It is stuck and asks nothing. Type what you decided.": no chat can build it until you answer.
- A Ready item that is ready to go again is not given a row of its own: it is built with its batch, as before (BL-31).
- The Held item also stays in "Waiting › Ready to go again" with its Unstick button, as before.
- BL-42 had no `**Estimate:**` line. My guess was build ~40–60 min; it took less. The line was not written, since the item
  left the backlog in the same commit.

**Blocked**: none. **Ideas added**: none. **Batches still waiting**: none (Ready is empty).

**To test by hand**: nothing.

## 2026-12-08 — Batch A: BL-41

**Built**
- BL-41 — Each project says how many items were added to its plan today (v1.39.0). Home, under the "Lists" line: "Added today: 27 in
  3 projects · Ideas added today: 3" (hidden at 0). A click opens the list by project ("bettracker · 12", then each `ID — title`, "built"
  on the shipped ones), with "Since 06:17 today (the last daily snapshot)" in your time and the help line. With one project chosen it
  counts that project; each card on Projects has its own "Added today: 12". `/api/projects` returns `addedToday` per project and
  `snapshot`; the snapshot is read in the same round (up to 6 more GitHub requests per round, none per visitor).
- The daily run now also writes `ALL_IDEAS.md`. Until its first run the site says "Can't tell which ideas were added today yet."
- Can't tell is never 0: an unreadable snapshot says "Can't tell what was added today" with "Make a new copy" (the all-built run on
  GitHub); a project unread now or by the snapshot is named.
- Added beyond the spec, said here: when the snapshot is older than 36 hours the open list says "That is more than a day ago, so this
  list holds more than today." with the same link. Items with no ID are not counted (nothing to compare).

**Needs you**
- The daily snapshot is not daily. The `ALL_BUILT_TOKEN` secret is empty in this repo, so the run reads GitHub with no login and is
  often refused (7 Dec: "GitHub repo list not read: HTTP 403", nothing written). The last snapshot is from 6 Dec 17:57 UTC, so today
  the line says "Added today: 38 in 6 projects" (everything since 6 Dec). Fix: set the secret (Settings → Secrets → Actions), then
  run all-built once. The run also starts hours after 09:17 UTC (17:57–22:58 on the last four days).
- selfchat shows 13 "added": it is in no snapshot yet. The first good run settles it.

**Blocked** none · **Ideas added** none · **By hand** nothing · **Batches waiting** none (Ready is empty)
- Suite: 331 unit + 63 e2e passed (3 live-only skipped), ~0.9 min.

## 2026-12-07 — Batch A: BL-40

**Built**
- BL-40 — A feature that vanished from every list is flagged (v1.38.0). The "Lists" line on Home, this repo's `check-lists` and the daily
  all-built check now say "<repo> <ID> is in no list." for every number, from 1 to the highest one the lists name, that is not an item
  in `FEATURE_BACKLOG.md` or `BUILT.md` and not on the header's `Dropped:` line. Each row has "Copy fix".
- First run on the real repos, 5 numbers in no list (nothing added to any Dropped line; the owner decides each):
  statmuse-builder SM-2 · footykit FK-41, FK-63 · boardkit BD-2 · halftime-timer HT-2. The daily all-built run will fail until they are settled.
- Three readings of the spec, said here: the "Item IDs are XX-1, XX-2, ..." line does not count as naming items (else every new repo
  shows XX-2 missing); a built line under "### Internal" counts as built (footykit FK-26); statmuse-builder's existing line
  "Dropped, never built, IDs not to be reused: SM-9 (...)" is read as a Dropped line.
- The `Dropped:` format is in CLAUDE.md, "backlogkit formats". Every other repo still needs that bullet copied, and its own
  `scripts/check-lists.mjs` does not have the rule yet (not edited from here): plan it per repo.

**Blocked** none · **Ideas added** none · **By hand** nothing · **Batches waiting** none (Ready is empty)
- Not done here: "Place this bet" next to "Place this leg" in What if. That is bettracker (`src/components/WhatIf.tsx`), not this repo.
- Suite: 319 unit + 57 e2e passed (3 live-only skipped), ~0.8 min.

## 2026-12-06 — Batch C: BL-33, BL-34, BL-35, BL-39

**Built**
- BL-33 — "Your turn" on top (v1.34.0). Two parts: "Answer these (n)" (every stuck item that asks you something,
  with its Answer button) and "Run these (n)" (the sessions to run). Empty parts say "No questions for you." /
  "Nothing to run yet.". Stuck is renamed "Waiting", is no longer red, and keeps "Ready to go again" and "Still waiting".
- BL-34 — Number strip (v1.35.0). First tile "Needs your answer" (red only above 0, goes to Your turn), then "Waiting"
  (plain, with "3 ready to go again · 3 still waiting" under it; the Waiting heading no longer repeats it). Done is a
  plain tile; its number is green only while something is new.
- BL-35 — "Last sessions" (v1.36.0): its own box under the numbers, one line per project that never wraps (project,
  day, batch, IDs; a heading with neither is shown cut at a word, at most 60 characters). No report text in the row.
- BL-39 — Search answers (v1.37.0). A big search box on top of Home, the same search as Ctrl+K (what is typed shows in
  both; the old small search row under the chips is gone). Words show an "Answer" box: one line per match with its
  state in bold (Built 21 Nov (v0.87.0) / Planned · Batch A, next session / Planned · waiting for FK-76 / Planned ·
  needs your answer / Waiting for your OK / Idea only, not planned (paywall) / Idea only, no project yet), at most 8
  then "and N more below", or "Nothing matches …". A click opens the item's card. An exact code keeps BL-20's box only.
  My reading of the spec: an item with no batch letter says just "Planned · no batch" (no session number).

**Blocked:** none. **Ideas added:** none.
**Still waiting:** no batches left under Ready.
**Test by hand:** nothing (all automated; screenshots in test-results/screens/bl39-*.png).

## 2026-12-06 — Batch B: BL-37, BL-38

**Built**
- BL-37 — "Lists: no problems": a health line on top of the home page (v1.32.0). Green "✓ Lists: no problems",
  or red "⚠ Lists: N problems" with one plain row each: planned and built, an ID twice in one file, wrong ID letters,
  a Ready item with no "In short", an unknown idea reason (BL-32's line moved here). As owner: "Take it out of the
  plan" (new one-click move, refuses anything not in BUILT.md) or the reason picker, saved at once with Undo; else
  "Copy fix". The rules now live in lib/list-health.mjs, used by check-lists too.
- BL-38 — Daily check of every real repo's lists (v1.33.0). The all-built run writes ALL_BUILT.md / ALL_BACKLOG.md,
  commits them, then fails with each problem in its summary (also: a parser that threw, items with no ID or title).
  A local run on the real public repos found one: bettracker I-4 has the reason "undefined" (fix it on the site).

**Blocked:** none. **Ideas added:** none.
**Still waiting:** Batch C (BL-33, BL-34, BL-35, BL-39).
**Test by hand:** one real "Take it out of the plan" + Undo on the live site, as owner (the tests mock GitHub).

## 2026-12-06 — Batch A: BL-31, BL-32, BL-36

**Built**
- BL-31 — "Sessions to run" counts items that are ready to go again (v1.29.0). An item whose Blocked line only names
  items that have all shipped now counts in its batch everywhere: top batch, "Next session / 2nd / 3rd", "Sessions
  to run" rows and their items, sessions left, copy texts, and the ▲ ▼ batch arrows (the page tells the server which
  items are ready again). It shows inside its batch with a green "ready to go again" tag and stays in Stuck too.
- BL-32 — The list-format warning in plain words, with its fix (v1.30.0). One line per idea: "bettracker I-4 has a
  reason the site doesn't know ("undefined"). Pick one:" with the reason picker; locked it says to press "Owner".
  Picking saves at once, the line goes, and the message at the bottom has Undo. The ID opens its card.
  Setting a reason anywhere (Ideas page too) now shows that message with Undo; Undo now also puts IDEAS.md /
  UNASSIGNED_IDEAS.md back.
- BL-36 — The copy button names the exact batch (v1.31.0). Buttons keep their short label; the copied text adds
  "backlogkit says the top batch is Batch A: GT-14. If you read a different top batch or different items on main,
  build nothing and tell me the difference." CLAUDE.md's "Batches" has the new line. The Build order page has no
  copy-message button, so nothing changed there.

**Blocked:** none. **Ideas added:** none.
**Still waiting:** Batch B (BL-37, BL-38), Batch C (BL-33, BL-34, BL-35, BL-39).
**Test by hand:** one real reason pick + Undo from the warning on the live site, as owner (the tests mock GitHub).

## 2026-12-05 — Batch C: BL-29, BL-30

**Built**
- BL-29 — A batch that is too big or in two places says so, with a one-click fix (v1.27.0). A batch with more than
  four items says "Too big for one chat: Batch A has 5 items. One chat should build 2 to 4." with "Split in two"; a
  batch whose items are apart in the file says "Batch B is in two places" with "Put together". Shown on the batch
  heading in "Will be built next" and on its "Sessions to run" row; same message + Undo as BL-27 (move "batch-fix").
  Locked, the warning says to press "Owner" to fix it.
- BL-30 — What each session did, next to its project (v1.28.0). Each repo's REPORTS.md is read with its other lists
  (newest 3 reports kept). "Sessions to run" has a second part, "Last sessions": each project's newest report from the
  last 7 days (project, "today"/day, "Batch A", the IDs, the first line); clicking opens the whole report as plain
  text. A shipped ID opens its card (the search for that code); IDs still planned say "Still to build: AL-1".
- Both were blocked on BL-25, BL-26, BL-27; all had shipped (v1.23.0, v1.24.0, v1.25.0), so both unblocked.
- Choices made where the specs were silent: blocked items count toward a batch's size (they keep their letter); the
  split's new letter is the first free one, as BL-27's "New batch"; splitting a batch that is also in two places puts
  it together too; "Still to build" only checks the IDs in the report's heading; a report's first line skips a bare
  label like "Built" and joins it with the line after.

**Blocked:** none. **Ideas added:** none.
**Still waiting:** no batches left; Ready is empty.
**Test by hand:** one real "Split in two" or "Put together" and its Undo on the live site, as owner (the tests mock
GitHub; a real move writes to a real repo, so it isn't run automatically).

## 2026-12-05 — Batch B: BL-27, BL-28

**Built**
- BL-27 — Change an item's batch on the site (v1.25.0). As owner, every Ready item's batch tag (Will be built next,
  Stuck, Build order page) opens a menu: each batch as "Batch A · 2 items" with its items underneath, "New batch",
  "Built alone (no batch)". Dragging a card onto another batch in "Will be built next" does the same. Saved to the
  repo at once (move "batch"); a message at the bottom says "AL-1 is now in Batch B." with Undo. Undo puts the file
  back exactly, or says FEATURE_BACKLOG.md changed on GitHub meanwhile and changes nothing (move "undo").
- BL-28 — Choose which batch runs next (v1.26.0). As owner, each batch heading has "Run this next", ▲ and ▼ (move
  "batch-order"); headings say "Next session", "2nd", "3rd"… (was "Later session"). Copy texts and "Sessions to run"
  follow the new order. Moving a batch above what it waits for says so: "DM-3 waits for DM-1 (Batch A). It will be
  skipped if Batch B runs first." Same message + Undo as BL-27.
- Choices made where the specs were silent: the drop target is the whole batch box, and dropping on "No batch yet"
  means "Built alone"; while unlocked, a card in "Will be built next" can be dragged, so a marquee selection starts
  from the gaps between cards, not on them; ▲ / ▼ step past batches whose items are all stuck (they are not shown);
  the waits warning only checks items in the same repo.

**Blocked:** none. **Ideas added:** none.
**Still waiting:** Batch C (BL-29, BL-30).
**Test by hand:** one real batch move and its Undo on the live site, as owner (the tests mock GitHub; a real move
writes to a real repo, so it isn't run automatically).

## 2026-12-05 — Batch A: BL-25, BL-26

**Built**
- BL-25 — Batches shown wherever planned items show (v1.23.0). "Will be built next" groups each project under batch
  headings ("Batch A · 2 items"); the next chat's batch says "Next session" in blue, the others "Later session", a
  Ready item with no letter is "No batch yet · built alone" in amber. Each heading has a button showing and copying
  what to type ("Build the backlog.", "Build Batch B.", "Build AL-5."). Project line: "4 items · 3 sessions". Stuck
  cards from Ready and Build order rows show "Batch B" (Ready items with no letter: "No batch yet"; Held: nothing).
- BL-26 — "Sessions to run" (v1.24.0). A box above the lanes: one row per project's next batch with its IDs, "about
  30–40 min" (only when every item has an estimate), "Unblocks: beta BE-2", the copy button, and a "Started" tick kept
  in this browser that clears itself once the batch has left the backlog. "Nothing to run yet" lists fully stuck
  projects with the reason ("waits for alpha AL-4 → run alpha Batch B first", "needs your answer" + a link to the card).
- Choices made where the specs were silent: batch headings count only the items that are not stuck; "Unblocks" lists
  only items for which this batch is the last thing missing (no questions); the Sessions box follows the project chips
  and hides while searching; a no-letter item that is first in Ready copies "Build the backlog.".

**Tests:** 244 unit + 39 e2e pass (3 live-only skipped), build OK, full check 0.8 min. New: batch parsing, grouping,
top batch, messages, sessions rows / reasons / ticks; e2e for headings, copy, tags, Started (reload and clearing).

**Blocked:** none in Batch A. **Still waiting:** Batch B (BL-27, BL-28) and Batch C (BL-29, BL-30): one new chat each,
Batch B first. **Ideas added:** none.

**Test by hand:** nothing; it is all covered by tests.

## 2026-11-24 — BL-24

**Built**
- BL-24 — A clearer Stuck section (v1.21.0). Stuck is split into "Ready to go again (n)", "Still waiting (n)" and
  "Needs your answer (n)", each with its plain line; empty groups are hidden. The lane heading and the number strip say
  "4: 3 ready to go again · 1 still waiting" (zero parts left out); project cards say "(n ready to go again)". Each card
  with IDs in its Blocked line shows "Waits for:" with one row per ID: ✓ green "FK-76 — footykit — built 2026-11-21",
  ⏳ amber "planned, not built yet" / "an idea in <repo>, not planned yet", ✕ red only for "not found in any project",
  and "is stuck but ready: unstick it first" with a "Go to GT-14" link that scrolls to that card. Under each row, the
  waited item's "In short" sentence (or title) in small grey text. The old red sentence moved into the opened card as
  "Original note: ...". Cards in "Ready to go again" have "Unstick" (locked: "Unlock as owner to unstick"), which opens
  the answer box filled with "Everything it waited for is built: FK-76 (footykit, 2026-11-21)."; Save works like Answer.
- Choices made where the spec was silent: the heading keeps its name "Stuck – needs you" (only the words after the
  number changed); a pure question card ("Needs your answer") keeps its question visible, since it has no checklist;
  the Build order page still says "can be unblocked" (the spec only named the Projects page).

**Tests:** 227 unit + 35 e2e pass (3 live-only skipped), build OK. New: grouping, header words, every checklist row,
the Unstick text, Unstick UI, no red in Ready, and the owner's screenshot case (GT-14/16/22 ready, GT-21 points to GT-14)
end to end, including Unstick → Save → GT-14 in "Will be built next".

**Blocked:** none. **Ideas added:** none.

**Test by hand:** nothing; it is all covered by tests.

## 2026-11-21 — BL-23

**Built**
- BL-23 — Build order: what to build first, across every repo (v1.20.0). A fifth place in the header, "Build order"
  (`#/order`). Rounds from the item IDs in `Blocked:` lines (as BL-21 reads them; a shipped ID is no longer a
  link; links cross repos): "Round 1 · Build these now", "Round 2 · Build these after round 1", ... Inside a round:
  most waited-for first (counting down the whole chain), then the shorter build estimate, then repo, then ID. Each row:
  ID (opens the item), title, repo, the "In short" sentence, "Opens: ..." and "After: ...". A stuck item whose named IDs
  have all shipped is in round 1 with the green "can be unblocked" note. "Needs you": a `Blocked:` line with no ID,
  an ID found nowhere, an idea ("Waits for an idea that is not planned yet: I-1"), or a loop ("These wait for each
  other: fix the Blocked lines"); what waits for one of these sits under it, pushed to the right. "Waiting for your
  go": every Held item. "Copy order" copies the rounds, one line per item: `Round 1 · AL-1 · alpha · Base`. The page
  only shows; it edits nothing.
- BL-23 was under Held; "build bl-23" was taken as the go.
- Rule text added to this repo's CLAUDE.md ("backlogkit formats", Blocked bullet).

**Asked and answered (2026-11-21)**
- A Ready item that waits for a Held item → it goes under that Held item in "Waiting for your go", pushed to the right.
- Project chips → the page has them; rounds are always worked out across every repo, the chips only hide rows, and
  round numbers stay the same (an empty round is not shown).
- An estimate that is a range → its middle counts (~40–60 min = 50).

**Decided without the spec saying** (say if you want it changed)
- "Build order" is the last of the five header tabs (NAV_PATTERN.md allows at most 5: the header is now full).
- A Held item stays in "Waiting for your go" whatever its `Blocked:` line says (its text shows there).
- An item that waits for several "Needs you" / Held items sits under the first one written in its `Blocked:` line.
- An item with no ID shows a dash and has no links. Copy order copies only the rounds (not the two piles), and only
  the projects chosen in the chips.
- The two piles use the same order as a round (most waited-for first, ...).

**For you / the Claude chat**
- Other repos that need the same sentence in "backlogkit formats" → Blocked (not edited from here): footykit,
  gauntlet, calendarkit, boardkit, rotationkit, halftime-timer, statmuse-builder, linkkit.

**Went wrong in this run**
- One shell command that wrote the new test files was cut short (a here-document); nothing ran from it. The files
  were rewritten and everything re-run.
- First full run: 1 old unit test failed (a list of the four header places needed the fifth). Fixed; re-run green.

**Tests:** 218 unit + 35 e2e pass locally (suite 0.5 min). New: 17 unit (rounds: a chain of 3, two waiting for one, a
shipped ID, a cross-repo link; the order inside a round; no-ID, unknown-ID, idea and loop items in "Needs you" with
their dependents; a loop of three ends; Held stays out; chips; the copied text; the page) and 1 e2e (opens from the
header, "Build these now", Copy order equals the order on screen, indented rows sit to the right, chips, reload, the
ID opens the item, no sideways scroll at 390 px), plus a live check that the page opens with real data.

**Blocked:** none. **Ideas added:** none.
**Test by hand:** nothing needed.

## 2026-11-21 — BL-22

**Built**
- BL-22 — "Paywall" as a sixth reason an idea isn't planned (v1.19.0). `[why: paywall]` is read from `IDEAS.md`
  and `UNASSIGNED_IDEAS.md`, has its own group "Paywall" on the Ideas page with the line "Needs something that
  costs money." under its name, its own row in Home's Ideas lane, its own address (`#/ideas/paywall`), and is in the
  owner's reason picker (which writes `[why: paywall]`). No idea was retagged.
- Rule text added to this repo's CLAUDE.md ("backlogkit formats", Ideas bullet).

**Decided without the spec saying** (say if you want it changed)
- The reasons list (what the files accept) is in the spec's order: waiting, paywall, decision, too-big, later,
  never. The Ideas page keeps the order it had (Needs your decision first, Maybe never last and folded) with Paywall
  put right after "Waiting on something".
- The other five groups have no explanation line; only Paywall got one, as specified.

**For you / the Claude chat**
- Retag footykit's I-15 and I-16 to `[why: paywall]` now that this is live.
- Other repos that need the same paywall sentence in "backlogkit formats" → Ideas (not edited from here): footykit,
  gauntlet, calendarkit, boardkit, rotationkit, halftime-timer, statmuse-builder, linkkit.

**Went wrong in this run**
- BL-21's code was pushed (cdcb617) before its list updates: the script editing the `.md` files failed on Windows
  line endings and the commit ran anyway. CI's version check fails on that one commit (1.18.0 had no `BUILT.md`
  line). The next commit (30e56fb) added the lists, report and rule text. History was not rewritten.
- CI's live check failed after BL-21 went live: it expected the Stuck heading to be only "Stuck – needs you N", and
  the live site now says "Stuck – needs you 3 · 1 can be unblocked". The check was fixed in a test-only commit.

**Tests:** 201 unit + 34 e2e pass locally (suite 0.5 min). New: paywall reads as a valid reason and is second in the
list; setting it writes the tag; a page test; one e2e with a fixture repo (idea under "Paywall", picker offers and
sends it). Three old expectations gained "Paywall" in their lists.

**Blocked:** none. **Ideas added:** none.
**Test by hand:** nothing needed.

## 2026-11-21 — BL-21

**Built**
- BL-21 — Stuck items say when the thing they wait for has shipped (v1.18.0). Every item ID written in a
  `Blocked:` line (its own ID left out) is looked up in every repo's lists. All shipped: the card turns green, says
  "HT-1 has shipped (halftime-timer, <day>): this can be unblocked" and goes to the top of Stuck. Some shipped: one
  line per ID saying which has shipped and which has not; the card stays where it was. Still planned: "Still waiting
  for HT-1 (planned in halftime-timer)". Nowhere: "HT-9 was not found in any project". No ID: nothing changes. The
  count ("1 can be unblocked") shows next to the Stuck number in three places: the number strip, the Stuck heading,
  and each project's card. The site only shows this; it edits nothing.
- Rule text added to this repo's CLAUDE.md ("backlogkit formats", Blocked bullet).

**Decided without the spec saying** (say if you want any changed)
- Several IDs, all shipped: one line per ID, then "All of them have shipped: this can be unblocked".
- A named ID that is only an idea (I-n / U-n): "Still waiting for I-3 (an idea in footykit, not planned)". Idea
  numbers repeat across repos, so I-n means the stuck item's own repo first.
- "Still waiting" and "not found" lines are yellow; only "can be unblocked" is green.
- Any capital-letters-dash-number counts as an ID, as the spec says, so "UTF-8" in a Blocked line would show
  "UTF-8 was not found in any project".

**Other repos that need the same sentence** in "backlogkit formats" → Blocked (not edited from here): footykit,
gauntlet, calendarkit, boardkit, rotationkit, halftime-timer, statmuse-builder, linkkit.

**Tests:** 197 unit + 33 e2e pass locally (suite 0.6 min). New: `tests/waits.test.ts` (IDs in a Blocked line, every
case's text, order, counts), three page tests, one e2e with fixture repos (green card first in Stuck, counts).
BL-22 had no `**Estimate:**` line: added "build ~10 min · suite ~1 min", a guess.

**Blocked:** none. **Ideas added:** none.
**Test by hand:** nothing needed.

## 2026-11-21 — BL-20

**Built**
- BL-20 — Searching a feature code explains it at the top (v1.17.0). A search that is exactly a code shows a box
  above the five lanes: code, title, Project, State (Planned / Blocked / Built · version · date / Idea), In short
  (built items: their description line; nobody wrote one: a dash; ideas: no such line) and a link. An unknown code:
  "No feature has the code CK-999". The normal results stay below.

**Decided without the spec saying** (say if you want any changed)
- "An idea I-n with its repo": both ways work. "demo I-2" or "I-2 demo" shows that repo's idea; "I-2" alone shows
  one box entry per repo that has an I-2 (only the chosen projects' when chips are on and they have one).
- "The dash optional" ("ck17") only counts when the letters are a prefix some item really uses, so a word like "ps5"
  stays an ordinary search. With the dash, any code counts ("XX-999" → the not-found line).
- "A link to the item" opens the file it is written in on GitHub (planned: straight to its heading in
  `FEATURE_BACKLOG.md`; built: `BUILT.md`; ideas: `IDEAS.md` / `UNASSIGNED_IDEAS.md`). Items have no page of their own
  on the site.
- A built item's title in the box drops its "(v1.3.0)" ending, since the State line says the version.
- BL-20 had no `**Estimate:**` line; none was added because it shipped in the same run (took 9 min, suite 0.6 min).

**Also fixed:** CI on main was red since the 2026-11-20 backlog commit: a unit test read the real
`UNASSIGNED_IDEAS.md` and expected it empty, and it now has U-1 and U-2. The test uses its own header-only text now.

**Tests:** 184 unit + 32 e2e pass locally (suite 0.6 min). New: `tests/code.test.ts` (detection and lookup across
planned, built, ideas), four page tests, and the e2e ("ck-17" shows the box with the built description; "CK-999"
shows the not-found line). One old e2e line changed: it assumed the oldest built day in the fixture was zulu's.

**Blocked:** none. **Ideas added:** none.
**Test by hand:** nothing needed; only whether the box reads well to you.

## 2026-11-20 — BL-19

**Built**
- BL-19 — Shared layout (v1.16.0), following NAV_PATTERN.md with footykit FK-65's header styles copied (FK-65 had
  shipped). Pinned header on every page: logo, ← → (this tab's own trail, with "Back to …" tooltips), breadcrumb
  (each part opens its neighbours), "Go anywhere" (Ctrl+K: pages, projects, idea groups, any item or idea by ID, or
  "Search everything for …"), the read time and Owner button. Accent colour now footykit's blue.
- **Where mapping (please check):** Home (all backlogs, the five lanes) · Projects · Ideas · Built. There is no
  Reports page on the site, so no tab for it.
- **What / How:** the project chips are the What row on Home, Ideas and Built (Ideas and Built can now be filtered by
  project too). On Projects, the sort dropdown became two How switches: Backlog changed / Last change / Created /
  Name, then Newest first / Oldest first (A–Z / Z–A for Name).
- **Every state in the address:** `#/?p=alpha,demo`, `#/ideas/later?p=demo`, `#/projects?sort=name-asc`, `#/?q=…`.
  Old `#/p/<repo>` and `#/all` still open. Change you'll notice: the chosen projects are no longer remembered by the
  browser separately — opening the bare address shows All projects (so a shared link always shows the same screen).
  The sort order is still remembered for Home's grouping.
- The old always-on search box is gone from the header (the pattern has "Go anywhere" there); a search shows an
  editable Search field with × in the page rows.
- Kept as dropdowns on purpose: the Ideas page's per-idea "reason" and "to repo…" pickers (owner actions, not choices
  of what's shown).

**Tests:** 169 unit + 31 e2e pass locally (suite 0.6 min). New `e2e/nav.spec.ts` covers NAV_PATTERN §6: header on
every page, same height, pinned after scroll; every tab / chip / switch / breadcrumb part navigates and reloads to the
same screen; ← → and browser back/forward; Go anywhere; clicks < 100 ms; layout shift < 0.01; no What dropdowns,
every icon-only control named; 390 px fits with no sideways scroll; screenshots of each page (desktop and 390 px).

**Blocked:** none. **Ideas added:** none.
**Test by hand:** only the look — whether it reads as one site with footykit.

## 2026-11-19 — BL-14, BL-15, BL-16, BL-17, BL-18, BL-13

**Built** (each its own commit and version, live after each push)
- BL-14 — Home page as five lanes (v1.10.0): Stuck – needs you (red), Will be built next, Waiting for your OK, Ideas,
  Done, always in that order, with five big clickable numbers on top. Buttons are now **Give OK** and **Plan it**;
  Now/Next/Ready/Held/Planned are gone from the screen (an e2e scan checks every page). Chips are 34 px with
  **All projects** first; the search box says "Search everything…".
- BL-15 — Cards anyone can read (v1.11.0): project name, then the `**In short:**` sentence, ID small at the right;
  specs without one show their title and "no summary yet". No coloured dots anywhere.
- BL-16 — Answer stuck items (v1.12.0): the Blocked question shows in red with its date; after unlocking, **Answer**
  → Save commits `**Answered (date):** <question> → <answer>` (`backlogkit: answer <ID>`) and the item leaves Stuck.
- BL-17 — Ideas by reason (v1.13.0): six groups (Maybe never last, folded), notes like dates shown small under the
  idea, a reason dropdown for the owner (`backlogkit: reason <ID> <why>`), one row per group on Home linking to it.
  Unknown `[why: …]` values show under "No reason yet" and in the site's warnings.
- BL-18 — Done: new since your last visit (v1.14.0): "N new since you last looked", one row per project (click to
  unfold), **Mark all seen**, green Done number while something is new. First visit = last 7 days.
- BL-13 — Marquee selection (v1.15.0): drag a box to select items; Shift/Ctrl adds; Esc or a click on empty space
  clears; "N selected · Copy · Clear"; Copy/Ctrl+C copies the items' Markdown grouped by project under `## <repo>`.

Tests: 154 unit + 22 e2e, all passing; full local suite ~0.4 min (26 s).

**Decided without the spec saying** (say if you want any changed)
- The top-bar link and tab title say "Home" instead of "Board".
- Stuck items have no Give OK (they need an answer first); "Unlock as owner to answer" shows only when moves are set
  up on the server.
- Unassigned ideas count in the Ideas lane only under All projects. While searching, the Ideas lane lists the matching
  ideas and Done lists matching built items from every day.
- Answers are put on one line, at most 2000 characters, dated with the server's (UTC) date.
- Planning a tagged idea drops its `[why: …]` tag. Empty reason groups show "None." with 0. The per-repo "Copy all"
  buttons on the Ideas page are gone (each idea keeps its copy button).
- The Done number shows the new count (grey 0 when nothing is new). Mark all seen marks what is shown, so with a
  project filter on, only that project's items.
- A marquee can also start on an item line (as in calendarkit); a plain click on an item opens it and keeps the
  selection.

**Internal**: CI's live check failed on the BL-14 push (it waited for exactly v1.10.0 while the BL-16 push had already
deployed v1.12.0). It now accepts this version or a newer one (`scripts/wait-live.ts`, with a test).
CI then caught a real BL-13 bug the local runs had missed (about 1 run in 4): right after a drag, a click that cleared
the selection could be undone a moment later by an update still queued from the drag. Fixed in v1.15.1 with a test
that failed on the old code.

**Blocked**: none. **Ideas added**: none.

**Test by hand**: nothing required. Only feel: try a marquee drag and the Answer box on the live site.

## 2026-11-19 — BL-11

**Built**
- BL-11 — One-click moves (v1.9.0). Your choices: a new fine-grained token `GITHUB_WRITE_TOKEN` for writes (the read
  token is untouched) and an owner password `OWNER_PASSWORD`. "Owner" in the top bar asks for the password once
  (checked by the server, kept in that browser; click "Owner ✓" to lock). Then the Ideas page has "→ Next" on each idea
  (cut from IDEAS.md / UNASSIGNED_IDEAS.md, added at the bottom of `## Held` with the repo's next free ID and a
  `From I-n (date)` line) and the board has "→ Now" on each Next item (Held → bottom of Ready, spec unchanged). Each
  click is one commit on the repo's default branch; if the branch moved meanwhile it reads again and retries, never
  forces. Nothing ever goes into Built. Without both env vars the site shows no buttons and /api/move answers 503.
  Tests: unit (text edits, ID numbering, CRLF kept, refusals), API against an in-memory GitHub (password, one commit,
  retry on a moved branch, unassigned → repo, token never in answers), UI and e2e (hidden until unlocked, wrong
  password, both moves, lock), and a live check that /api/move refuses without the password. ~8 min by the clock;
  full local suite ~0.4 min (23 s).

**Decided without the spec saying**: an unassigned idea gets a repo picker next to its button ("that repo" has no
answer otherwise); the idea's date goes on the From line; the next ID is one more than the highest of the repo's
prefix in FEATURE_BACKLOG.md or BUILT.md, and a repo with no IDs yet is refused rather than given an invented prefix;
an unassigned move is two commits (target repo first, so a failure leaves the idea in both places, never lost, and
says so).

**Follow-up fix (v1.9.1)**: v1.9.0 took the live site down ("Could not load projects") for about 15 minutes:
api/projects.ts imported ./move without a file extension, which Vite and Vitest accept but Node on Vercel does not.
Fixed, and a new test loads every function under plain Node (it fails on the v1.9.0 code).

**Blocked**: none. **Ideas added**: none.

**You must do by hand** (needs your logins): create the fine-grained token (all repos, Contents: read and write) and
add `GITHUB_WRITE_TOKEN` and `OWNER_PASSWORD` in Vercel → backlogkit → Settings → Environment Variables, then redeploy.

## 2026-11-19 — BL-12

**Built**
- BL-12 — Board redesign (v1.8.0): the board is Now, Next, Built stacked full width (Later and every idea gone; ideas
  only on the Ideas page, and search no longer finds them on the board). Titles wrap (up to 2 lines), are the brightest
  text on the row, IDs dimmed; Now has bigger titles and a highlighted border. Repos are colour dots (stable hue from
  the repo name, name on hover), hidden when one repo is filtered. Built is one line, e.g. "Built (7 days) 5 — demo 4 ·
  zulu 1", and opens on click grouped by repo (most items first, newest first within). Summary line and "no estimates
  yet" removed; selected chips are filled with the accent colour; empty sections say "Nothing here" without a box.
  Tests: unit (order, no ideas, dots, Built fold/groups/counts, empty sections, filter) and e2e (stacked full width,
  long title wraps unclipped at 700 px, Built collapsed/expands, dot colours stable and hidden on one repo, filled chips,
  Now larger, title brighter than ID). ~5 min by the clock; full local suite ~0.4 min (21 s).

**Decided without the spec saying**: while searching, Built opens by itself so matches are visible; repo groups in
Built and the collapsed counts are ordered by item count (as in the spec's example); rows inside a Built repo group
have no dot (the group heading has it); a title longer than 2 lines at the current width still ends in "…" until opened
(the spec's "up to 2 lines"). No estimate line was added to BL-12 since it shipped in the same commit.

**Blocked**: none. **Ideas added**: none. **Test by hand**: nothing (whether the new layout feels right is your call).

## 2026-11-19 — BL-9, BL-10

**Built**
- BL-9 — Board home page (v1.7.0): `#/` is now a board with Later (every IDEAS.md + Unassigned), Next (Held), Now
  (Ready) and Built (last 7 days, "All built" link to a new `#/built` page). One line per item (tag, ID, title), click
  to open in place, red Blocked badge, column counts and the summary line, project chips remembered in this browser,
  grouped by the Projects sort order. Project cards, Ideas-page repo links and old `#/p/<repo>` URLs open the board
  filtered to that repo; `#/all` opens the board. Project page and All repos view removed. Copy shows on hover.
  Search now filters the board from any page; while searching, Built looks through every day, not just 7.
  Estimates: item badge when opened, and a total under Now and Next.
- BL-10 — Compact project cards (v1.7.0): one line `v… · devices · pushed … · built …` then live site and repo
  links; Backlog changed row gone (still the sort key); suite time and estimate total in the card's tooltip.
  Tests: unit (columns, placement, Blocked counted once, 7-day cutoff, chips + storage, old URLs, search, card meta,
  dashes, tooltip), e2e (the same in a real browser with a fixed clock, copy on hover, sort order shared with the board).
  Both built together: ~6 min by the clock; full local suite ~0.3 min (16 s).

**Decided without the spec saying**: project cards still show "Planned N (Ready / Held) · Blocked N"; Unassigned ideas
have no chip (shown under All only); BL-11's estimate line is a guess.

**CI**: two runs failed installing Playwright (Ubuntu package mirror timed out on GitHub's runner), fixed by a re-run;
the live job then failed the logo test, a race (it read the image once, before a slow load); it now waits, and the
local run serves the logo slowly so the old check fails there.

**Blocked**: none. **Ideas added**: none. **Test by hand**: nothing.

## 2026-11-18 — BL-5, BL-6, BL-7, BL-8

**Built**
- BL-5 — Real logo (v1.3.0): an SVG logo (a ticked list) in the header and as the favicon, in `public/logo.svg`.
  Tests: e2e checks the header logo and favicon load.
- BL-6 — Browser tab title follows the page (v1.4.0): "backlogkit · calendarkit backlog", "· All repos", "· Ideas",
  "· Projects", "· search “…”". Tests: unit for the titles, e2e for switching pages.
- BL-7 — Ideas page (v1.5.0): Ideas tab (`#/ideas`), Unassigned first (new `UNASSIGNED_IDEAS.md`, empty), then each repo
  with ideas, copy buttons, search finds U-n ideas; CLAUDE.md has the Unassigned and "assign U-n to <repo>" rules.
  Tests: unit (parsing: missing, empty, items; loader; page; search), e2e (groups, absent repos, copy, search).
- BL-8 — Time estimates (v1.6.0): Estimate badge on planned items, measured "took" badge on built items, Suite time row
  on project cards (from a `Suite time:` line in each repo's `BUILT.md` header), totals per repo and across all repos;
  rule added to CLAUDE.md. Tests: unit (estimate, took and suite line: present, missing, malformed; totals), e2e.
  Took ~4 min by the clock; full local suite ~0.5 min (unit + typecheck + build + e2e, 24–32 s this run).

**Blocked**: none. **Ideas added**: none.

**Other repos that need the BL-8 rule added to their CLAUDE.md** (repos with list files that backlogkit can read
without a token): gauntlet, statmuse-builder, calendarkit, footykit, rotationkit, selfchat, boardkit, linkkit; plus
any private repos with lists.

**Test by hand**: nothing (all automated).
