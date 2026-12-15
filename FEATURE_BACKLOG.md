# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-50 — Home's first screen is the real "Will be built next" section, batch boxes and all
**In short:** Opening the site shows the "Will be built next" section itself, with its batch boxes and copy buttons, without scrolling.
**Batch:** G
From the owner, 2026-12-15 (screenshot of the section: heading "Will be built next 35", the bettracker group with Batch D / E / F boxes, "Build the backlog." copy button, "Run this next", then selfchat): "when i said that the will be built next section should appear on the screen as the screen loads i meant this section".
BL-45 put a one-line-per-item list at the top instead; that is not what he meant.
- On load at 1920×1080 with the bookmarks bar on, the section in the screenshot starts on the first screen: its heading, the first project group and at least its whole top batch box (items, copy button, "Next session") are visible with no scrolling.
- Whatever sits above it shrinks to make room: "Your turn" becomes one line (count + link) when it has something and disappears when it has nothing; the numbers line goes under the section.
- BL-45's one-line list is removed: the section is on screen, so the list would say the same thing twice.
- Nothing inside the section changes.
**Tests:** e2e at 1920×1080 and 1366×768: after load, with no scroll, the "Will be built next" heading and the first batch box's copy button are inside the viewport; with "Your turn" empty there is no empty band above; the old one-line list is not in the page.

## Held (needs the owner's "go"; never built from "build the backlog")
