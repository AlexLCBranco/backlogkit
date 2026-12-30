# CLAUDE.md — backlogkit

One website listing all of the owner's projects (AlexLCBranco on GitHub): description, links, status, and each repo's
planned items, built items and ideas. Project info is hand-edited in `projects.json`; the lists are read live from each repo.

Testing: everything automatable is automated (no manual checklists, no browser windows left open). Never invent data:
a field nobody filled in shows as a dash.

## Vercel requests are a budget (owner's rule, 2026-11-24)

Vercel's free plan gives 1M CDN requests per rolling 30 days, shared by every one of the owner's projects; going over
pauses them all. Every page, file, API call and prefetch on a `*.vercel.app` site counts; local runs cost nothing.
- The full Playwright suite runs **locally** (against a local production build), never against the live site unless
  the owner asks for it.
- After a push the live site gets only a **small smoke check**: the tests tagged `@smoke` (load the site, the version,
  the move guard). `playwright.config.ts` runs only those when `LIVE_URL` is set; `LIVE_FULL=1` lifts that, only on
  the owner's request.
- Check the live `/version.json` at most every 30 s (`scripts/wait-live.ts`), and stop once it shows the new version.
  Don't open live pages in a browser to look around when a local run shows the same thing.

## Feature backlog, built list and ideas (owner's standing workflow, updated 2026-11-15)

Three lists, never mixed:
- `FEATURE_BACKLOG.md`: planned work only. Nothing built is ever in it. It is the only list of planned work:
  "next", "queued" or "plan" sections in other docs are history, not the plan.
- `BUILT.md`: shipped work only, newest first.
- `IDEAS.md`: ideas the owner mentioned that are not planned (maybe later, maybe never). Never built from directly.
- `UNASSIGNED_IDEAS.md` (this repo only): ideas from the owner that fit no repo yet, as `- U-n — the idea (YYYY-MM-DD)`
  (own U IDs, never reused). Shown first on the site's Ideas page. Never built from directly.

The owner's messages. Always read the lists from `main` on GitHub, never from your local checkout or branch
(Claude Code sessions run on a branch made at session start, so `git pull` there does NOT bring in backlog
items added later): run `git fetch origin main`, then read with `git show origin/main:FEATURE_BACKLOG.md`
(same for `BUILT.md` and `IDEAS.md`). Before building, merge `origin/main` into your branch.
- "build what's planned" / "build the backlog": build only the items under Ready in `FEATURE_BACKLOG.md` on
  `origin/main`. If there are none, say "Backlog is empty" and stop. Never build from `IDEAS.md`, `PLAN.md` or
  any other doc, and never fill gaps in a spec with your own defaults: ask.
- "what's planned" / "what's in the backlog": read `FEATURE_BACKLOG.md` only. List each item as
  `BL-n — title — one plain sentence on what changes in the app`. Build nothing.
- "what's built" / "what shipped" (maybe "since <date>" or "last N"): read `BUILT.md` only and list it.
- "ideas" / "what ideas": read `IDEAS.md` only and list it as `I-n — idea`.
- "next batch" / "build the backlog": the top batch only, then stop (see "Batches"). "build Batch X": that batch
  only. "next": the top item only. "build BL-n": that item only.
- "assign U-n to <repo>": cut it from `UNASSIGNED_IDEAS.md` and add it at the bottom of that repo's `IDEAS.md` with the
  next free I ID and a `From U-n` line.
- "promote I-n": cut it from `IDEAS.md` and add it at the bottom of Ready in `FEATURE_BACKLOG.md` with the next free
  BL ID and a `From I-n` line. Build it only if the owner also asks for that.

Before building, list the IDs and titles you are about to build, in plain words.

When an item ships: in the same commit/PR as the code, cut it from `FEATURE_BACKLOG.md` and add it at the top of
`BUILT.md` under that day's `## <YYYY-MM-DD>` heading (one heading per day, newest first) as
`- BL-n — title (v<version>)`, then at most one plain sentence on what the owner sees. An item is never in both files. IDs are
never reused. Work shipped without a backlog item (a direct request, a fix) gets the same line without the ID:
`- title (v<version>)`. Housekeeping the owner can't see (handoff notes, pins, test-only or CI fixes, docs) goes under a
`### Internal` subheading at the bottom of that day, not in the main list. The same format is used in every one of
the owner's repos, so they can be merged into one `ALL_BUILT.md`.
`ALL_BUILT.md`, `ALL_BACKLOG.md` and `ALL_IDEAS.md` (the daily snapshot "Added today" compares with, BL-41) are generated here by `scripts/all-built.mjs` (the `all-built` workflow, daily and on
demand) from every repo on GitHub plus `projects.json`. Never edit them by hand.
Time estimates (BL-8; the site shows them):
- Each planned item carries a line `**Estimate:** build ~N min · suite ~M min` (build = a Claude Code session building
  it; suite = the repo's full local test suite; ranges like `~10–20 min` are fine, minutes only). When you read an item
  that has none (listing the backlog or before building), add that line at the bottom of its spec and say in your
  reply that it's a guess. This is the one edit you make to backlog items yourself.
- When an item ships, its `BUILT.md` line ends with the real numbers, measured (clock time from starting the item to
  its commit, and the last full local suite run's duration), never guessed: `- BL-n — title (v<version>) (took N min, suite M min)`.
- Keep one line in `BUILT.md`'s header (above the first `## ` day), updated after every full local suite run:
  `Suite time: last ~N min (YYYY-MM-DD) · longest ~M min (YYYY-MM-DD)` (longest = the longest run you measured).

Follow this file's other rules (branches, tests, version bump) as usual.

When the owner mentions something that isn't to be built now (an aside, "later", "someday", "maybe"), add it at the
bottom of `IDEAS.md` as `- I-n — the idea in plain words (YYYY-MM-DD)` and say so in the report. Never put an idea
in the backlog yourself. An idea that fits no repo goes at the bottom of `UNASSIGNED_IDEAS.md` here as `- U-n — the idea
(YYYY-MM-DD)` instead.

If an item is unclear or blocked, don't guess: leave it in `FEATURE_BACKLOG.md` with a `Blocked:` note saying what's
missing, and continue with the next one. Don't add, rewrite or reorder backlog items yourself; only remove shipped
ones, add `Blocked:` notes and turn them into `**Unblocked**` lines (see "backlogkit formats"). End with a short report: built / blocked / ideas added / what the owner must test by
hand (only what couldn't be automated). Also save that report at the top of `REPORTS.md` (newest first: date, item IDs, the report text) in the same commit, so the owner's Claude chat can read it without a paste. A pasted prompt overrides this section.

## backlogkit is the control panel for batches (owner's rule, 2026-12-05)

backlogkit is how the owner controls what every repo builds and in which session. The owner: it "has to be insane
and easy to follow", and "the best app we have usability wise". For every feature here:
- One look answers "what do I run next, where, and what do I type". The owner never has to open a repo file to find out.
- Every action is one click (or one drag), saved at once, shown without a reload, and confirmed in one plain sentence
  with an Undo.
- Anything the site cannot know (for example whether a Claude Code chat is running) is said in plain words, never guessed.
- A warning always comes with the button that fixes it.
- If the owner has to ask what something on the page means, the feature is not done.
- The build runner has no plan of its own (owner, 2026-12-15: "the runner and backlogkit go hand in hand"): what it
  builds, and in what order, is always what BacklogKit shows (the Run list, `RUN_LIST.md`); nothing the runner does is
  decided in a file the owner never sees.

## Batches: one session builds one batch (owner's rule, 2026-12-05; same text in every repo)

Why: a session that builds many items fills its context, gets summarised, forgets its own earlier decisions and
costs the owner far more usage. Short sessions are cheaper and make fewer mistakes.
- "build the backlog" / "next batch": build the top batch only, then stop. "build Batch X": that batch only.
  "next": the top item only. "build <ID>": that item only.
- backlogkit's copy buttons paste that message plus what the site expects, naming the batch and every ID it will build
  (BL-36): `Build the backlog. backlogkit says the top batch is Batch A: GT-14, GT-21. If you read a different top
  batch or different items on main, build nothing and tell me the difference.` The copied text must always name the IDs.
- Every item under Ready in `FEATURE_BACKLOG.md` has a `**Batch:** <letter>` line right under its `**In short:**`
  line. Batches are chosen in Claude chat when the spec is written (2 to 4 items that touch the same part of the
  app). The items of a batch sit together in the file, in build order. Never change a batch letter or move an item
  between batches. An item with no `**Batch:**` line is a batch of its own. Items outside Ready have no batch.
- "The top batch" is the batch of the first item under Ready that is not blocked. One session builds one batch and
  nothing else. When the batch is closed out, stop, even if the owner's first message said "build the backlog" and
  even if there is room left. The report names the batches still waiting.
- Blocked items in the batch are skipped as usual (or unblock themselves, where this file has that rule) and stay
  in the backlog with their batch letter.
- The build runner's sessions (rule of 2026-12-28; the message says "The build runner started this session"): the IDs
  the message names are the whole job. Items of the same batch with a `Blocked:` line are left out on purpose; they are
  not a difference. Nobody will answer a question, so never end on one: a question for the owner goes in that item's
  `Blocked:` line. If a named ID is not under Ready on `main`, or is still blocked, leave it, build the other named ones,
  and list what was left and why at the end of the report. Build nothing only when none of the named items can be built.
- The chain message (backlogkit BL-86; it starts with "Build these batches one after another"): the chat that gets it is
  a foreman and builds nothing itself. For each batch the message names, in that order, it starts one fresh sub-agent
  (never a fork: a clean memory is the point), tells it which batch and IDs to build by this file's rules, and waits
  until it is done, touching nothing in the folder meanwhile. The sub-agent is that batch's one session: its own full
  check, one push, its report in `REPORTS.md`. It must not end its turn before the check has ended and the push is done:
  it starts the check in the background, writing to a log, and looks at that log in one waiting command.
  Items the message calls stuck are left out on purpose; they are not a difference. The foreman keeps only the ten
  lines of each report and never answers a `Blocked:` question. It checks on `origin/main` that the batch really was
  pushed, and stops the chain at the first batch that was stopped, failed its check or built nothing. It also writes
  the chain's two lines, at the top of `REPORTS.md` (make the file if there is none), each a heading with nothing under
  it, committed and pushed at once and alone. backlogkit reads them (BL-87), so keep them exact; an item with no batch
  is named by its ID:
  before the first batch `## <YYYY-MM-DD> — Chain started: Batch A, Batch Q, BD-9`, and at the end
  `## <YYYY-MM-DD> — Chain ended: built all 3` or
  `## <YYYY-MM-DD> — Chain ended: built A, Q · stopped at BD-9: <why, in one sentence>` ("built none" when none was).
- Never work through an auto-compact. If the session's context is past about half, or it has been summarised once,
  finish the item in hand, close out what is finished, stop, and say which items of the batch are left.
- One item at a time: finish an item and commit it (code, version bump, lists) before touching the next. Never
  leave edits of the next item in the tree while testing or pushing the one before.
- After editing a list file (`FEATURE_BACKLOG.md`, `BUILT.md`, `IDEAS.md`, `REPORTS.md`), check with `git diff --stat`
  that it really changed before you commit: an edit can fail silently (it has, on Windows line endings).
- Tests while building an item: only that item's own tests. The repo's full check (everything this file asks for
  before a push) runs once per batch, on a clean tree, before the push.
- Never start a test command in watch mode. Give every test command a time limit of 10 minutes; if it is still
  running then, stop it, find out why, and say so in the report.
- Only one full check runs on the PC at a time (backlogkit BL-76). At closeout, run each command of the full check as
  `node scripts/full-check.mjs "<command>"`, in the background: it first waits for another repo's check to end. The
  10 minutes count from its "Running now" line, and it stops the command itself then. Tests while building an item do
  not go through it. If it waited, the report says so ("waited 12 min for calendarkit's check"). The script is the same
  in every repo: change it in backlogkit only.
- Closeout, once per batch: full check, one push, one live version check if the repo has a live site (inside the
  Vercel budget, where this file has one), the lists and the report as this file asks, then a report to the owner
  of at most ten lines.
- Where the repo has a `REPORTS.md`, the report's heading there names the batch:
  `## <YYYY-MM-DD> — Batch A: <the IDs built>` (backlogkit reads it).

## backlogkit formats (owner's rule, 2026-11-19; same text in every repo)

backlogkit (the owner's site that shows every repo's lists) reads these lines; keep them exact.
- Specs: every item in `FEATURE_BACKLOG.md` has, as the first line under its `### ID — title` heading,
  `**In short:** <one plain sentence: what the owner will see change, no code words>`. If nothing visible changes,
  say so ("Nothing changes on screen: ...").
- Blocked: a `Blocked:` line means the item can't be built yet. "build the backlog", "next batch" and "next" skip
  blocked items (they stay where they are) until they are unblocked. There are two kinds (rule of 2026-11-24):
  - It waits only for other items: write it with no question, naming each item's repo and ID, like
    `Blocked: waits for footykit FK-76, calendarkit CK-34`. It unblocks itself: on "build the backlog", "next batch",
    "next" or "build <ID>", look each one up in that repo's `BUILT.md` on GitHub's `main`. When all have shipped,
    replace the line with `**Unblocked (YYYY-MM-DD):** footykit FK-76 shipped (v0.87.0)` (every item, with its
    version) and build the item in that same run; say so in the report. Otherwise it stays blocked.
  - It asks the owner something: write the question with a "?". It waits on the owner, even when every item named in
    it has shipped. An answer replaces the line with `**Answered (YYYY-MM-DD):** <the question> → <the answer>`; from
    then on the item is built normally.
  Every item an item needs first must be written by ID in its `Blocked:` line, also when the line is mainly a question
  to the owner: backlogkit's Stuck section and Build order page only see the IDs written there, and say when they
  have shipped.
- Ideas: every idea in `IDEAS.md` ends with one reason tag saying why it isn't planned: `[why: waiting]` waits on
  something (a data source, a key or account, another feature, an outside event; the idea's text says which),
  `[why: paywall]` needs something that costs money (paid data, a paid API, a paid plan);
  `[why: decision]` needs the owner to decide something, `[why: too-big]` needs splitting first, `[why: later]` not
  important yet, `[why: never]` probably never. Tag only from what the owner said; if he gave no reason, leave the tag
  off (backlogkit shows it under "No reason yet"). The owner can also set it from backlogkit.
- Dropped (rule of 2026-12-07): an item the owner dropped on purpose, never built, is named on one line in
  `FEATURE_BACKLOG.md`'s header (above `## Ready`): `Dropped: BT-12 (why), BT-19 (why)`. backlogkit says
  "<repo> <ID> is in no list" for every number, from 1 to the highest one the lists name, that is not an item in
  `FEATURE_BACKLOG.md` or `BUILT.md` and not on that line. Only the owner decides what goes on it; its IDs are never reused.
- Going public (rule of 2026-12-15): in `GO_PUBLIC.md` a step (`- [ ] Owner: <step>`) may end with
  `[notes: <heading>]`, where <heading> is the exact text of one `## ` heading in the notes below the steps. backlogkit
  cuts the tag from the step and shows that one section (up to the next `## ` heading) in a "Why / details" fold right
  under the step. A heading that is not in the file shows as "(notes section not found: <heading>)". The owner's own
  open steps show first, under "Waiting on you".

## A 5-year-old must understand it (owner's rule, 2026-11-20; same text in every repo)

Everything the app shows must be easy for a 5-year-old to understand in one read: rules, labels, statuses, buttons,
help, empty states and errors. Short sentences, everyday words, no jargon or abbreviations left unexplained, one idea
per line, and a worked example with real data where it helps. If the owner has to look something up outside the app,
or ask what something on screen means, the feature is not done. Applies to every feature.
