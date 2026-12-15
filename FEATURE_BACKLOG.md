# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-49 — A batch move that did not reach GitHub is never shown as saved

**In short:** After you press "Run this next", ▲ or ▼, the page checks that GitHub really has the new order; if it does not, the old order comes back and a red line says "Not saved".
**Batch:** F

Top priority: a failure of the backlog system (owner's rule, 2026-11-21: "this app can't have glitches").

What happened (owner, 2026-12-15, screenshot in Claude chat): "Will be built next" showed rotationkit with Batch G (RK-20)
first, "Next session", copy button "Build the backlog.", and Batch D "2nd". The owner pasted that into Claude Code.
Claude Code read `main` and found Ready as D, E, F, G (head 08e65f9), so it built nothing and asked (BL-36's guard worked).
Checked from Claude chat the same night:
- rotationkit `main` has Ready in the order D, E, F, G, with RK-20 last and still `Blocked: waits for rotationkit RK-22`.
- GitHub's push log (`gh api "repos/AlexLCBranco/rotationkit/activity?ref=main"`) has no BacklogKit commit on `main`,
  on any day, and no forced push. No `backlogkit:` commit is in the file's history.
- At v1.46.1, `parseBacklog` + `batchesOf` on that file give Batch D first. So the page's order did not come from
  reading `main`. The only code path that puts another order on the page is `applyMove` after `/api/move` answers ok.
- Not known: which button the owner pressed and what message he saw. Not known: why `/api/move` would answer ok
  without the branch moving. Do not guess either one.

1. Find the cause first. Read Vercel's logs for `/api/move` on 2026-12-15 if you can reach them. Check whether
   `GITHUB_WRITE_TOKEN` can write to rotationkit (ask GitHub, with the token only on the server, never printed).
   Try to reproduce locally against a fake GitHub. Say in the report what the cause was, or "cause not found".
2. Whatever the cause: after every move that writes (every action in `api/move.ts`), read the branch's head again
   from GitHub. If it is not the commit the move just made, answer an error and no `updates`. The error is one plain
   sentence: `Not saved: GitHub still has the old order. Nothing changed. Try again.` (word it per action).
3. The page changes order only from an answer that passed step 2. On an error the order on screen stays as it was
   and the message is red, with no Undo.
4. Opening or reloading the page always shows the order on `main` (it does today; keep a test for it).

Tests: API test where the branch update answers 200 but the next head read still gives the old commit → error, no
`updates`; API test where the token cannot write (403) → the same red sentence with the reason; e2e: an error answer
to `batch-order` leaves the batches in their old order, shows the red line, and the copy buttons keep their old text.
**Estimate:** build ~20–30 min · suite ~2 min

## Held (needs the owner's "go"; never built from "build the backlog")
