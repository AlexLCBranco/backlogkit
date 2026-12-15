# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-54 — Build runner: sessions use the model set in the config, and the window says which model each one used
**In short:** The runner's window says which model and effort every session ran on, and they are the ones you picked (Opus 5.5, Medium), not whatever the PC's default happens to be.
**Batch:** A

Owner, 2026-12-15: "and which model is that gonna use", then a screenshot of his Claude Code model picker showing "Opus 5.5 · Medium": "this is what i use on claude code". Today `claudeArgs` in `scripts/build-runner.ts` passes no model, so a headless session takes the PC's Claude Code default, which nobody has checked is the same as the picker in the app he chats in.

What to build:
1. Two optional settings in `build-runner.config.json`: `model` and `effort`. When set, every session is started with them. Find the real flag names and accepted values with `claude --help` (and the model's exact name as this PC's Claude Code lists it); do not guess them. Put the owner's choice, Opus 5.5 at Medium effort, in `build-runner.example.json` and in the owner's own config file on this PC (it is not committed; edit it in place and keep his repo list).
2. A setting the installed Claude Code does not accept (unknown model, unknown effort, no such flag) stops the run before any session starts, with one plain sentence naming the setting and what is accepted. Never fall back to another model silently.
3. The start line of each round names what was asked for ("bettracker: round 1: starting a new session for Batch J (BT-112) on Opus 5.5, Medium"). When the session ends, read the model it really ran on from its JSON output, if the output has it, and print it on the "session ended" line; if it differs from what was asked, say so on its own line starting "Warning:". If the output does not name the model, print "model used: not reported" rather than repeating the setting. The summary and the log carry the same.
4. No `model` in the config: behave as today, and the start line says "on this PC's default model".
5. `--dry-run` prints the model and effort it would use, and runs the same check as point 2.

Tests (automatic, with the stand-in claude): the flags are passed when set and absent when not; a refused model stops the run before a session; the reported model is printed; a different reported model gives the warning; no model in the output gives "not reported". Existing runner tests unchanged.
**Estimate:** build ~15–25 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")

