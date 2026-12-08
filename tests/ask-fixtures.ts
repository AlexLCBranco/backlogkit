// BL-42: the two rows of the owner's screenshot (2026-12-08, "Your turn › Answer these (2)"), as they were that day.
//   bettracker BT-46: under Held, "Blocked: waits for gauntlet GT-23", no question, GT-23 built. Under its Blocked line
//     the spec goes on, and names a web address with a "?" in it.
//   gauntlet GT-24: three questions in one Blocked line (one names GT-25), and an older "**Answered**" line.
// Plus GT-26 (Ready, asks nothing, its wait has shipped) and GT-27 (still waiting).
import { waitData } from './wait-fixtures';

export const GT24_Q1 =
  'hover and clicks are built on the NBA cards (2026-12-07) and on the football cards, on both Slates (2026-12-08; REPORTS.md has the lists). What is left needs your answers: (1) Notes: an NBA card with its note box is much wider than its 561 × 96 cell, and this item says sizes do not change; where do the notes go, or do they wait for GT-25?';
export const GT24_Q3 = '(3) Archive files freeze no sport Slate today (Football or NBA + Football); build that here?';
export const GT24_Q4 = '(4) "Hide scores / Show score" and "⋯" are on no Slate widget today; what should they do?';
export const GT24_ANSWERED =
  '**Answered (2026-12-08):** (2) The Football Slate itself takes nothing from the pointer today (no hover, no click, no notes); should football cards hover and click, on both Slates? → "yeah every slate combined or not should have all the features available man"';

export const BT_BACKLOG = `## Ready

### BT-90 — Plain item
**In short:** A plain thing gets built.
Text.

## Held

### BT-46 — Day header opens that day's gauntlet whiteboard page
**In short:** Click a day in the Bets table and the gauntlet whiteboard opens on that day's page, when there is one.

From the owner, 2026-11-24. Held because it needs a gauntlet feature that does not exist yet.
That is gauntlet GT-23 (written 2026-11-24).
Blocked: waits for gauntlet GT-23

When gauntlet has it, this item is small:
- Each day header in the Bets table gets a small whiteboard mark that opens
  \`https://gauntlet-home.vercel.app/?date=<that day>\` in a new tab. The day is the header's own date (game date).
- Tests: unit test for the address built from a date; e2e that the header's mark has the right href.
`;

export const GT_BACKLOG = `## Ready

### GT-24 — The NBA + Football Slate does everything the single Slates do
**In short:** On the combined Slate every card hovers, clicks and takes notes exactly like the NBA Slate and the Football Slate.
**Batch:** A
Blocked: ${GT24_Q1} ${GT24_Q3} ${GT24_Q4}
${GT24_ANSWERED}

From the owner, 2026-12-07: "the combined slates have to be hoverable".

### GT-25 — Combined Slate layout: one block per sport, no box inside a box
**In short:** The combined Slate shows football together and NBA together.
**Batch:** A
Text.

### GT-26 — A link in the corner
**In short:** A small link shows in the corner.
**Batch:** B
Blocked: waits for GT-23

### GT-27 — Slate colours
**In short:** The Slate gets new colours.
**Batch:** B
Blocked: waits for GT-25
`;

export const ASK_FILES = {
  bettracker: { 'FEATURE_BACKLOG.md': BT_BACKLOG },
  gauntlet: { 'FEATURE_BACKLOG.md': GT_BACKLOG, 'BUILT.md': '## 2026-12-08\n- GT-23 — A link opens the page of a given day (v0.50.0)\n' },
};

export const askData = () => waitData(ASK_FILES);
