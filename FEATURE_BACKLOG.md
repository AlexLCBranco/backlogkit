# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-55 — Run list: pick the batches in BacklogKit, and the build runner builds exactly those, in that order
**In short:** In "Will be built next" you tick the batches you want built and put them in order; then you start the runner on your PC and it builds those batches and nothing else, each in a new session.
**Batch:** A

Owner, 2026-12-15, after the runner's first real runs (it builds every buildable batch of every repo in its config): "can i control it more", "so when i want him to build a set of batches i ask u to set up these settings with batches i want done right", then: "ok so i want the backlogkit to design the batches for the runner to build then". Read in chat as: BacklogKit is where he chooses which batches a run builds and in what order (not: BacklogKit groups items into batches; that stays as it is, set in chat and with the batch menu). If the owner meant the second, stop and say so.

The site (owner only, same password and write path as the other moves, `api/move.ts`):
1. Every batch box under "Will be built next" gets one button, "Add to run list" (blocked batches: disabled, with the reason in plain words). One click, saved at once, shown without a reload, one plain sentence with Undo.
2. A "Run list" box at the top of "Will be built next": the picked batches in order, each as "gauntlet · Batch N · GT-60" with ▲ ▼ and Remove; "Add every batch that can be built" (added in the same order "Will be built next" shows them on the page, top to bottom) and "Clear" (both with Undo). Empty: "Nothing picked. The runner builds only what is on this list."
3. Under the list, what to do next in one line: "Start the runner on your PC: build-runner.cmd in the backlogkit folder." and, as the site cannot see the PC: "This page can't see whether the runner is running."
4. A batch on the list whose items are all in `BUILT.md` shows "built ✓ (v…)" and leaves the list the next time the list is saved; one that became blocked says why.
5. The list is saved in this repo on GitHub's `main` as `RUN_LIST.md`, one line per batch, readable by a person (`- gauntlet Batch N: GT-60`; a no-letter item as `- boardkit BD-9`). A commit that only changes `RUN_LIST.md` must not redeploy the site (Vercel ignored build step), and reading it must cost no extra Vercel requests beyond what the page already makes.

The runner (`scripts/build-runner.ts`):
6. At start it reads `RUN_LIST.md` from this repo's `origin/main` (fetch, do not rely on the checkout) and builds exactly those batches, in that order, one new session each, with the message the site's copy button gives for that batch ("Build Batch N. BacklogKit says Batch N is GT-60. If you read …"; the top batch keeps "Build the backlog. …"). The config's repo list now only says where each repo's folder is; its order no longer decides anything.
7. Before any session: every listed repo must have a folder in the config and be a clean clone on main, else nothing starts and one plain sentence says which repo and why. Entries already built or blocked are skipped with a line saying so. An empty or missing list: "The run list is empty. Pick batches in BacklogKit." and it ends.
8. A batch that does not ship stops the rest of that repo's entries (as today, with the session's last words); other repos' entries go on. The usage limit still stops everything. The summary lists every entry: built (version), skipped (why), stopped (why), not reached.
9. `--all` builds every buildable batch of every repo in the config, in the order "Will be built next" shows them on the site (owner, 2026-12-15, watching a run go bettracker → backlogkit → … → boardkit: "why is it not following the backlogkit order"; the run followed the config file's repo order, which he never sees). The order comes from the same code the page uses, never from the config. `--dry-run` shows the whole list and what would happen to each entry.
10. The runner never builds a batch of the repo it is running from (this one): such an entry is refused before the run with "Build backlogkit's own batches in a normal Claude Code chat: the runner can't rebuild itself while it runs." The site says the same on a backlogkit batch's button.
The runner still never pushes; it does not edit `RUN_LIST.md`.

Tests (automatic): site: add, reorder, remove, add all, clear, each with Undo; blocked batch can't be added; built entry shows built and drops on the next save; the file's lines. Runner, with the stand-in claude: builds only the listed batches in list order across two repos; a non-top batch gets the "Build Batch X." message naming its IDs; built and blocked entries skipped; missing folder or dirty repo stops before any session; a batch that does not ship stops that repo's later entries only; empty list ends at once; `--all` as before; an entry for this repo is refused. One e2e: pick two batches, see them in the Run list in order, reload, still there.
**Estimate:** build ~40–60 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")

