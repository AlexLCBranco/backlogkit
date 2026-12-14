// BL-48: a plan written as a table (selfchat's FEATURE_BACKLOG.md, saved from GitHub on 2026-12-14) is read as items,
// and list health reports an ID written where an item starts that the reader skipped.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { listProblems, writtenIds } from '../lib/list-health.mjs';
// @ts-expect-error plain JS script, no types
import { allBacklog, listCheck } from '../scripts/all-built.mjs';
import { counts, firstSentence, parseBacklog, parseBuiltDays, tableRow } from '../lib/lists.mjs';
import { MoveError, answerBlocked, heldToReady, idPrefix, ideaToHeld, setBatch } from '../lib/moves.mjs';

const SELFCHAT = readFileSync(new URL('./selfchat-backlog.md', import.meta.url), 'utf8');
const SC_BUILT = '# Built\n\n## 2026-12-10\n- SC-22 — SelfChat on the phone (v3.4.0)\n- SC-28 — Opens ready to type (v3.4.0)\n';
const SC_IDS = ['SC-29', 'SC-30', 'SC-31', 'SC-32', 'SC-33', 'SC-34', 'SC-35', 'SC-36', 'SC-37'];

describe('a plan written as a table (BL-48)', () => {
  const sections = parseBacklog(SELFCHAT);
  const planned = sections.filter((s) => s.kind !== 'other');
  const items = planned.flatMap((s) => s.items);

  it("selfchat's real backlog gives SC-29 to SC-37 as planned items, in file order", () => {
    expect(items.map((i) => i.id)).toEqual(SC_IDS);
    expect(sections.filter((s) => s.items.includes(items[0]!))[0]!.name).toBe('Approved');
    expect(planned.map((s) => [s.name, s.kind])).toEqual([['Next', 'ready'], ['Approved', 'ready'], ['Candidate', 'held']]);
  });

  it('takes the ID, title and notes from the cells; the first sentence that is not a quote is the "In short"', () => {
    const sc36 = items.find((i) => i.id === 'SC-36')!;
    expect(sc36.title).toBe('SelfChat is laggy: measure, then fix');
    expect(sc36.heading).toBe('SC-36 — SelfChat is laggy: measure, then fix');
    expect(sc36.body).toMatch(/^Owner, 2026-12-13: "selfchat is really laggy now/);
    expect(sc36.short).toBe('Build this before anything else in this list.');
    expect(sc36.table).toBe(true);
    expect(sc36.blocked).toBe(false);
    expect(sc36.batch).toBeNull();
    expect(items.find((i) => i.id === 'SC-32')!.short).toBe('Next to the project chip (SC-31), one tap sets the kind: Build (the start value, not shown), Idea, Question.');
    expect(items.every((i) => i.short)).toBe(true);
  });

  it('reads table rows: header and divider rows are not items, bold IDs and "\\|" in a cell are fine', () => {
    expect(tableRow('| ID | Feature | Notes |')).toBeNull();
    expect(tableRow('|---|---|---|')).toBeNull();
    expect(tableRow('| **XX-4** | A \\| B | n1 | n2 |')).toEqual({ id: 'XX-4', title: 'A | B', notes: 'n1 | n2' });
    expect(tableRow('Not | a row')).toBeNull();
  });

  it('firstSentence: "..." does not end a sentence; only quotes → the first one', () => {
    expect(firstSentence('Owner ("a ... b"). Real words here. More.')).toBe('Real words here.');
    expect(firstSentence('Owner, 2026-12-10: "sure".')).toBe('Owner, 2026-12-10: "sure".');
    expect(firstSentence('')).toBeNull();
  });

  it('a table inside a "### " item stays part of its spec', () => {
    const s = parseBacklog('## Ready\n\n### BL-1 — Thing\n**In short:** A.\n\n| BL-9 | x | y |\n\n### BL-2 — Next\n**In short:** B.\n');
    expect(s[0]!.items.map((i) => i.id)).toEqual(['BL-1', 'BL-2']);
    expect(s[0]!.items[0]!.body).toContain('| BL-9 | x | y |');
  });

  it('the ID letters come from table rows too', () => {
    expect(idPrefix(SELFCHAT, '')).toBe('SC');
  });

  it('BacklogKit never edits a table row: moves refuse in plain words', () => {
    const plain = /is a row in a table .* never changes them, so change SC-29 in that repo itself\./;
    expect(() => setBatch({ backlog: SELFCHAT, id: 'SC-29', batch: 'new' })).toThrow(plain);
    expect(() => heldToReady({ backlog: SELFCHAT.replace('## Candidate', '## Held'), id: 'SC-29' })).toThrow(plain);
    expect(() => answerBlocked({ backlog: SELFCHAT, id: 'SC-29', answer: 'yes', date: '2026-12-14' })).toThrow(plain);
    expect(() => ideaToHeld({ ideasText: '- I-1 — An idea\n', ideaId: 'I-1', backlog: SELFCHAT, built: SC_BUILT })).toThrow(MoveError);
    expect(() => ideaToHeld({ ideasText: '- I-1 — An idea\n', ideaId: 'I-1', backlog: SELFCHAT, built: SC_BUILT })).toThrow(/writes its plan as a table/);
  });
});

describe('list health: an item the reader skipped (BL-48)', () => {
  const check = (backlog: string, built = SC_BUILT, prefix = 'SC') =>
    listProblems({ repo: 'selfchat', prefix, planned: parseBacklog(backlog), built: parseBuiltDays(built), written: writtenIds(backlog, prefix) }).filter((p) => p.kind === 'unread');

  it("selfchat's real backlog has nothing unread", () => {
    expect(check(SELFCHAT)).toEqual([]);
  });

  it('fires for a table the reader cannot read (as before BL-48: only "### " headings were read)', () => {
    // The old reader in effect: the rows' IDs are written but nothing reads them.
    const ps = listProblems({ repo: 'selfchat', prefix: 'SC', planned: [], built: parseBuiltDays(SC_BUILT), written: writtenIds(SELFCHAT, 'SC') }).filter((p) => p.kind === 'unread');
    expect(ps.map((p) => p.id)).toEqual(SC_IDS);
  });

  it('fires for an ID written where an item starts but in a shape the reader skips', () => {
    const backlog = '## Ready\n\n### SC-40: colon, not a dash\nText.\n\n#### SC-41 — too deep\n\n- SC-42 — a list line\n\n### SC-43 — Fine\n**In short:** Fine.\nFrom SC-44 in the text is not an item.\n';
    const ps = check(backlog);
    expect(ps.map((p) => p.id)).toEqual(['SC-40', 'SC-41', 'SC-42']);
    expect(ps[0]!.text).toBe('selfchat SC-40 is written in the plan, but BacklogKit could not read it as an item, so the site leaves it out.');
    expect(ps[0]!.copy).toMatch(/^In selfchat: SC-40 in FEATURE_BACKLOG\.md is not written the way BacklogKit reads an item\. Write it as a heading "### SC-40 — <title>"/);
  });

  it('a built or dropped ID written as a heading is fine ("## SC-22 spec"); unread IDs are not also "in no list"', () => {
    expect(check('## SC-22 spec — the phone\n\n## Ready\n')).toEqual([]);
    const all = listProblems({ repo: 'x', prefix: 'XX', planned: parseBacklog('Item IDs are XX-1.\n\n## Ready\n\n| XX-1 | ok | text. |\n\n### XX-2: bad\n'), built: [], highest: 2, written: writtenIds('| XX-1 | ok | text. |\n### XX-2: bad\n', 'XX') });
    expect(all.map((p) => `${p.kind} ${p.id}`)).toEqual(['unread XX-2']);
  });
});

describe('headings outside Ready and Held are not planned items (daily check fix, 2026-12-14)', () => {

  const project = { repo: 'selfchat', error: null, parseError: null, prefix: 'SC', highest: 0, dropped: [], written: writtenIds(SELFCHAT, 'SC'), planned: parseBacklog(SELFCHAT), built: parseBuiltDays(SC_BUILT), ideas: [] };

  it("selfchat's SC-22 spec sub-headings (### Design, ...) are no problem for the daily check", () => {
    expect(listCheck({ projects: [project], unassigned: { ideas: [] } })).toEqual([]);
  });

  it('they are not counted as planned, and ALL_BACKLOG.md leaves them out', () => {
    expect(counts(project.planned, [])).toMatchObject({ ready: 9, held: 0, planned: 9 });
    const md = allBacklog({ projects: [project] });
    expect(md).toContain('#### SC-36 — SelfChat is laggy: measure, then fix');
    expect(md).not.toContain('### SC-22 spec');
    expect(md).not.toContain('#### Design');
  });
});
