# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-45 — Home: "Will be built next" shows on the first screen
**In short:** When the site opens, the list of what will be built next is on screen at once, without scrolling.
**Batch:** A
From the owner, 2026-12-10, with a screenshot of Home at 1909×898: "the will be built next section on backlogkit has to
appear on the first load of the page so like maybe the your turn section should be smaller i dont really know but the
will be built next section has to be somewhere in here cause thats the main purpose of me loading the website".
Today: Home shows the project chips, the lists check, "Added today", the search box, "Your turn" (Answer these, Run
these), six number tiles and "Last sessions"; the items that will be built next are only a number on a tile ("9").
- "Your turn" gets small: "Answer these" is one line when it has nothing ("No questions for you"), with no heading
  block around it; each "Run these" row is one line (project, batch, IDs, the copy button, the "Started" box); the
  explaining sentence moves into a hover on an ⓘ.
- Right under it, a "Will be built next" list: every item that is ready to build, in build order (the same order as the
  Build order page), one line each: project, ID, title, batch. A click opens the item as elsewhere. It follows the
  project chips at the top.
- The six tiles shrink to one thin line of numbers under that list (each still clickable); "Last sessions" stays last.
- At 1909×898 with 9 items waiting, the whole "Will be built next" list is visible without scrolling. With more items
  than fit, the list shows as many as fit and a "+ n more" link; it never pushes "Your turn" off the screen.
**Tests:** unit for the list's items and order (equal to Build order's); e2e at 1909×898 with fixture data (2 runs, 0
questions, 9 ready items): the last ready item's bottom edge is inside the window without scrolling; with 3 questions
"Your turn" grows and the list still starts on the first screen.

### BL-46 — The name is written "BacklogKit"
**In short:** Everywhere the site shows its own name it reads "BacklogKit", with the two capital letters.
**Batch:** A
From the owner, 2026-12-10, with a screenshot of the browser tab "backlogkit · Home": "should be written like BacklogKit
low caps feels stupid".
- The browser tab's title (`index.html`, `src/nav.ts`), the header, the login screen and any other text the owner
  reads say "BacklogKit". Where the word is a project's name in a list or a chip (the repo "backlogkit" next to
  "footykit", "gauntlet"), it stays as the repo is named.
- Nothing in addresses, file names, the repo name or `projects.json` keys changes.
- **Answered (2026-12-10):** "ok and that should be a standard for all apps with like first letter caps in that situation
  and if theres a secondary letter that deserves caps do that too". The rule for every app of the owner: where an app
  shows its own name, the first letter is a capital, and so is the first letter of a second word inside the name
  (BacklogKit, CalendarKit, FootyKit, BetTracker, SelfChat, StatMuse Builder). calendarkit CK-57 and footykit FK-115
  carry it there; BetTracker, Gauntlet, SelfChat and StatMuse Builder already write theirs that way.
**Tests:** unit for the page titles; e2e: the tab title on Home and on a search reads "BacklogKit · …".

## Held (needs the owner's "go"; never built from "build the backlog")
