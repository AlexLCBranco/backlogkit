# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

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
