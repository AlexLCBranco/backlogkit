// BL-42: "Answer these" shows the question, and only real questions.
import { beforeAll, describe, expect, it } from 'vitest';
import { noteQuestions, parseBacklog, parseBlocked } from '../lib/lists.mjs';
import { QUESTION_CHANGED, answerBlocked } from '../lib/moves.mjs';
import { sessionsPlan } from '../src/batches';
import { boardItems } from '../src/board';
import { askLines, askWhy, asksOwner, stuckGroup } from '../src/waits';
import type { Data } from '../src/types';
import { BT_BACKLOG, GT24_ANSWERED, GT24_Q1, GT24_Q3, GT24_Q4, GT_BACKLOG, askData } from './ask-fixtures';
import { waitData } from './wait-fixtures';

let data: Data;
beforeAll(async () => {
  data = await askData();
});
const item = (id: string) => boardItems(data, 'name-asc', null).find((i) => i.id === id)!;

describe('the Blocked note ends at a blank line (BL-42)', () => {
  it("BT-46: the note is its own line only, not the spec text under it", () => {
    const bt46 = parseBacklog(BT_BACKLOG).find((s) => s.kind === 'held')!.items[0]!;
    expect(bt46.blockedNote).toEqual({ text: 'waits for gauntlet GT-23', date: null });
  });
  it('a note still runs over the lines right under it', () => {
    expect(parseBlocked('Blocked: which colour\n  for the header?\n\nMore spec text?')!.text).toBe('which colour for the header?');
  });
});

describe('the questions in a Blocked note (BL-42)', () => {
  it('one question; several questions, word for word; none', () => {
    expect(noteQuestions('which colour?')).toEqual(['which colour?']);
    expect(noteQuestions(`${GT24_Q1} ${GT24_Q3} ${GT24_Q4}`)).toEqual([GT24_Q1, GT24_Q3, GT24_Q4]);
    expect(noteQuestions('waits for gauntlet GT-23')).toEqual([]);
    expect(noteQuestions(null)).toEqual([]);
  });
  it('a "?" inside a web address is not a question', () => {
    expect(noteQuestions('opens `https://gauntlet-home.vercel.app/?date=<that day>` in a new tab.')).toEqual([]);
    expect(asksOwner('waits for GT-23 (its address is /?date=2026-12-08)')).toBe(false);
  });
  it('a "?" before a closing quote or bracket counts; words after the last "?" stay with it', () => {
    expect(noteQuestions('He said "blue or red?" Then (really?) Pick one. Waits for FK-1.')).toEqual(['He said "blue or red?"', 'Then (really?) Pick one. Waits for FK-1.']);
  });
  it('what a row shows and why it is there', () => {
    expect(askWhy(askLines(`${GT24_Q1} ${GT24_Q3} ${GT24_Q4}`))).toBe('Asks you 3 things');
    expect(askWhy(askLines('which colour?'))).toBe('Asks you 1 thing');
    expect(askLines('the owner picks a colour.')).toEqual({ questions: ['the owner picks a colour.'], asks: false });
    expect(askWhy(askLines('the owner picks a colour.'))).toBe('It is stuck and asks nothing. Type what you decided.');
  });
});

describe('which list an item is in (BL-42)', () => {
  const group = (id: string) => stuckGroup(item(id).waits);
  it('a question → Answer these, also when it names an item', () => {
    expect(group('GT-24')).toBe('answer');
    expect(item('GT-24').blockedNote!.text).toBe(`${GT24_Q1} ${GT24_Q3} ${GT24_Q4}`); // the old Answered line is not part of it
  });
  it('no question and everything shipped → never Answer these, under Held and under Ready', () => {
    expect([item('BT-46').section, group('BT-46')]).toEqual(['held', 'ready']);
    expect([item('GT-26').section, group('GT-26')]).toEqual(['ready', 'ready']);
  });
  it('still waiting → Waiting', () => {
    expect(group('GT-27')).toBe('waiting');
  });
});

describe('"Run these" (BL-42)', () => {
  it('a Held item that asks nothing and waits for nothing more gets its own row, after its project\'s batch row', () => {
    const rows = sessionsPlan(data, 'name-asc').rows;
    expect(rows.map((r) => [r.repo, r.label, r.items.map((i) => i.id), r.message, r.why])).toEqual([
      ['bettracker', 'Not in a batch yet · BT-90', ['BT-90'], 'Build the backlog.', 'First in this project’s plan'],
      ['bettracker', 'BT-46 alone', ['BT-46'], 'Build BT-46.', 'Everything it waited for is built: gauntlet GT-23'],
      ['gauntlet', 'Batch A', ['GT-25'], 'Build the backlog.', 'First in this project’s plan'],
    ]);
    expect(rows[1]!.copy).toBe('Build BT-46. backlogkit says BT-46 waited only for gauntlet GT-23, and that is built now. If you read something else on main, build nothing and tell me the difference.');
    expect(rows[1]!.key).toBe('bettracker:BT-46');
    expect(rows[2]!.skips).toEqual(['GT-24']);
  });
  it('a project with nothing under Ready still gets the row', async () => {
    const d = await waitData({ bettracker: { 'FEATURE_BACKLOG.md': BT_BACKLOG.replace(/### BT-90[^#]*/, '') }, gauntlet: { 'BUILT.md': '## 2026-12-08\n- GT-23 — A link (v0.50.0)\n' } });
    const plan = sessionsPlan(d, 'name-asc');
    expect(plan.rows.map((r) => r.label)).toEqual(['BT-46 alone']);
    expect(plan.waiting).toEqual([]);
  });
  it('a Held item that still waits, or asks something, gets no row', async () => {
    const d = await waitData({ a: { 'FEATURE_BACKLOG.md': '## Held\n\n### AA-1 — One\nBlocked: waits for AA-9\n\n### AA-2 — Two\nBlocked: waits for AA-3. Which colour?\n', 'BUILT.md': '## 2026-12-01\n- AA-3 — Three (v1.0.0)\n' } });
    expect(sessionsPlan(d, 'name-asc').rows).toEqual([]);
  });
});

describe('answering one question of several (BL-42)', () => {
  const answer = (backlog: string, question: string | undefined, a = 'Yes.') => answerBlocked({ backlog, id: 'GT-24', answer: a, date: '2026-12-09', question });
  it('that question leaves the Blocked line and gets its own Answered line; the others stay open', () => {
    const out = answer(GT_BACKLOG, GT24_Q3);
    expect(out.left).toBe(2);
    expect(out.backlog).toBe(GT_BACKLOG.replace(`Blocked: ${GT24_Q1} ${GT24_Q3} ${GT24_Q4}`, `Blocked: ${GT24_Q1} ${GT24_Q4}\n**Answered (2026-12-09):** ${GT24_Q3} → Yes.`));
    const gt24 = parseBacklog(out.backlog)[0]!.items[0]!;
    expect(gt24.blocked).toBe(true);
    expect(noteQuestions(gt24.blockedNote!.text)).toEqual([GT24_Q1, GT24_Q4]);
    expect(out.backlog).toContain(GT24_ANSWERED);
  });
  it('the last question takes the Blocked line away', () => {
    let b = answer(GT_BACKLOG, GT24_Q1).backlog;
    b = answer(b, GT24_Q4).backlog;
    const last = answer(b, GT24_Q3);
    expect(last.left).toBe(0);
    expect(parseBacklog(last.backlog)[0]!.items[0]!.blocked).toBe(false);
    expect(last.backlog.match(/\*\*Answered/g)).toHaveLength(4);
  });
  it('bold Blocked lines keep their form', () => {
    const out = answerBlocked({ backlog: '## Ready\n\n### X-1 — One\n- **Blocked:** red? blue?\n', id: 'X-1', answer: 'No.', date: '2026-12-09', question: 'red?' });
    expect(out.backlog).toBe('## Ready\n\n### X-1 — One\n- **Blocked:** blue?\n**Answered (2026-12-09):** red? → No.\n');
  });
  it('a question that is not in the note any more is refused', () => {
    expect(() => answer(GT_BACKLOG, 'what colour?')).toThrow(QUESTION_CHANGED);
  });
  it('no question named: the whole note is answered, as before', () => {
    expect(answer(GT_BACKLOG, undefined).backlog).toContain(`**Answered (2026-12-09):** ${GT24_Q1} ${GT24_Q3} ${GT24_Q4} → Yes.`);
  });
});
