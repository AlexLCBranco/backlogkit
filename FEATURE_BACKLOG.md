# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-52 — Build runner: one script that opens a new Claude Code session for each batch, one after the other
**In short:** You start one script and walk away: it builds a repo's top batch in a fresh Claude Code session, then the next batch in another fresh session, until nothing buildable is left or something goes wrong.
**Batch:** A

Owner, 2026-12-15: "since none of these items on the backlog need my input directly until they get built cant i just put them all to build somehow in a system where claude code goes to the next backlogkit item on a new session". Owner, same day, to "Go on BL-52, with sessions approving their own edits and commands inside the repo folder?": "ok … so i can start this one". Earlier try for context: the scheduled tasks "Build backlog — <repo>" (2026-11-19) were dropped after their first test; this is different (a local loop on the owner's Windows PC, one batch per session, stops at the first problem).

**Answered (2026-12-15):** unattended sessions can't stop to ask "may I run this command?", so the runner has to start Claude Code in a mode that approves edits and commands in that repo's folder by itself. OK to run it that way? → ok. Keep it as narrow as Claude Code allows: that repo's folder only.

What it is: a script on the owner's PC (Windows; PowerShell or Node, started by one `.cmd`), kept in this repo under `scripts/`. It takes repo folders (a small local config file listing each repo's folder on the PC, not committed). For each repo, in a loop:
1. `git pull` on main. Work out the top batch with the same code the site uses (`lib/lists.mjs`, `src/batches.ts` logic: first Ready item that is not blocked; self-unblocking Blocked notes count as buildable only when the items they wait for are in that repo's `BUILT.md` on main). No buildable batch → this repo is finished.
2. Start a NEW headless Claude Code session in that folder with exactly the text the site's copy button gives for that batch (BL-36 text, naming the batch and every ID). Check the current flags with `claude --help` before writing this; do not guess them. One session = one batch, never continue a session.
3. When the session ends, pull again and check that every open ID of that batch is now in `BUILT.md` on main. Yes → next round. No → stop this repo (never retry, never skip ahead) and record the session's last output as the reason.
Stops for good, for every repo, when Claude Code reports the usage limit. Repos run one after the other by default; a switch runs one loop per repo side by side (different repos never touch each other).

What the owner sees: one log file and, at the end, a short summary per repo: batches built (IDs, versions), where it stopped and why in plain words ("BT-111 was not in BUILT.md after the session; it said: …"). BacklogKit itself needs no change: built items already show up as built.

Never: build Held items, build a blocked item, run two sessions in the same repo at once, push anything itself (the sessions push, as today), keep going after a session that did not ship its batch.

Tests (automatic): the loop against a stub in place of `claude` (ships the batch → goes on; ships nothing → stops with the reason; reports the usage limit → stops everything; nothing buildable → ends at once; a batch whose Blocked note is satisfied on main is built). The real `claude` is not run in tests.

## Held (needs the owner's "go"; never built from "build the backlog")

