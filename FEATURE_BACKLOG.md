# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-47 — A "Going public" page: the steps left before each site can be shown to strangers
**In short:** A new "Going public" page shows, for each project meant to go public, its public name, the steps still left and who does each one.
**Batch:** D
From the owner, 2026-12-13, after the StatMuse Builder launch talk: "put that on a section oon backlogkit like steps to make it live or public something like that".
- Source: a `GO_PUBLIC.md` file at the top of a project's repo on `main`, read the same way the other lists are read. The first one exists: statmuse-builder. A repo without the file is simply not on the page. Never guess steps from other files.
- File format (keep exact; same in every repo): a `Public name: <name>` line, a `Status: <text>` line, then a `## Steps` section with one step per line: `- [ ] <who>: <step>` open, `- [x] <who>: <step>` done. `<who>` is `Owner`, `Claude chat` or `Claude Code`. Everything after the steps (other `##` sections) is notes: shown folded under "Notes", never parsed.
- The page: `#/public`, with a "Going public" link in the header beside the other pages. One box per project: the repo name and its public name, the status line in its own words, "3 steps left" (or "Ready to post" when none are open), then the open steps first, in file order, each starting with who does it ("You", "Claude chat", "Claude Code"). Done steps sit folded below as "Done (2)".
- Steps for "You" do NOT go into "Your turn": going public is slow and optional, and that list must stay short (BL-42, BL-45).
- Read only: steps are ticked in the file from Claude chat. No tick buttons on the site in this item.
- No project has the file: the page says "No site is getting ready to go public yet." A file with no `## Steps` section shows the project with "This file has no steps list", never an empty box and never hidden.
- A dead project (Graveyard) is not on this page.
**Tests:** unit: the parser on the real statmuse-builder file's shape (public name, status, open and done steps, who), a file with no steps section, a file with notes after the steps; e2e: the page with two fixture projects (one with open steps, one all done) shows the counts, the order and the folded done steps; the header link opens it; "Your turn" is unchanged by an open Owner step.

## Held (needs the owner's "go"; never built from "build the backlog")
