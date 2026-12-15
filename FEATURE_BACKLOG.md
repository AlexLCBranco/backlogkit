# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-53 — Going public: "Waiting on you" first, each decision with its reasons
**In short:** The Going public page shows your own open steps first, in a "Waiting on you" block, and a step that names a notes section shows that section right under it.
**Batch:** A

Owner (2026-12-15, chat): "those open decisions are on backlogkit in a clear and clever way right" ... "along with all other relevant information". Today the page lists every open step in file order (about 25 for calendarkit, most of them build work), his own steps only carry the "You" tag, and the reasons sit in the folded Notes.

What changes on the Going public page, per project:
- The open steps whose who is "You" come first, under the heading "Waiting on you (n)", in file order. The other open steps follow under "Build steps (n)", in file order. A project with no open step of his has no "Waiting on you" block. Done steps, Notes and the "n steps left" line stay as they are.
- Above the projects, one line: "Waiting on you: n steps across m sites" (not shown when n is 0).

One addition to the GO_PUBLIC.md format (same in every repo; update the header comment of `lib/go-public.mjs` and the "backlogkit formats" section of CLAUDE.md in the same commit):
- A step may end with `[notes: <heading>]`, where <heading> is the exact text of one "## " heading in the notes. The parser cuts the tag from the step's text and keeps the heading with the step.
- On the page such a step has a fold right under it, closed by default, titled "Why / details", that shows that one section (from its "## " line to the next "## " line or the end of the file), drawn the way Notes are drawn. The full Notes fold stays.
- A tag whose heading is not in the file: the step's text shows without the tag, followed by "(notes section not found: <heading>)". Nothing else breaks.
- calendarkit's GO_PUBLIC.md already has such tags (written 2026-12-15); until this ships they show as plain text at the end of the step.

Tests: unit tests for the parser (tag read and cut from the text, tag with a missing heading, a step without a tag unchanged, a "[notes: ...]" in the middle of a step left alone) and for the order (his steps first, file order kept in both groups, counts); e2e on the page: the block comes first with the right count, a project without his steps has no block, the fold opens the right section and only that one, the top line counts across projects.

## Held (needs the owner's "go"; never built from "build the backlog")

