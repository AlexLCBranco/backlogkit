// BL-29: a batch that is too big or in two places, found and fixed as a text edit of FEATURE_BACKLOG.md.
import { describe, expect, it } from 'vitest';
import { batchProblems, fixBatch } from '../lib/moves.mjs';
import { parseBacklog } from '../lib/lists.mjs';

const item = (id: string, letter: string | null, ...extra: string[]) =>
  [`### ${id} — Title ${id}`, `**In short:** ${id} in plain words.`, ...(letter ? [`**Batch:** ${letter}`] : []), ...extra, 'Spec text.', ''].join('\n');
const file = (...items: string[]) => ['# Feature backlog — demo', '', 'Preamble.', '', '## Ready', '', ...items, '', '## Held (needs the owner\'s "go")', '', item('DM-99', 'Z')].join('\n');
const ready = (text: string) => parseBacklog(text).find((s) => s.kind === 'ready')!.items.map((i) => `${i.id}:${i.batch ?? '-'}`);
/** Each item's text without its Batch line, by ID: "nothing else changes". */
const bodies = (text: string) =>
  Object.fromEntries(parseBacklog(text).flatMap((s) => s.items.map((i) => [i.id, i.body.replace(/^\*\*Batch:\*\*.*\n/m, '')])));
const head = (text: string) => text.slice(0, text.indexOf('## Ready'));
const tail = (text: string) => text.slice(text.indexOf('## Held'));

const BIG = file(item('DM-1', 'A'), item('DM-2', 'C'), item('DM-3', 'C', 'Blocked: waits for DM-1'), item('DM-4', 'C'), item('DM-5', 'C'), item('DM-6', 'C'), item('DM-7', null));
const SPLIT = file(item('DM-1', 'B'), item('DM-2', 'B'), item('DM-3', 'A'), item('DM-4', 'B'), item('DM-5', null), item('DM-6', 'B'));

describe('batchProblems (BL-29)', () => {
  it('finds a batch of more than four items and a batch in two places; fine batches are not in the map', () => {
    expect(batchProblems(parseBacklog(BIG)[0]!.items)).toEqual(new Map([['C', { count: 5, tooBig: true, split: false }]]));
    expect(batchProblems(parseBacklog(SPLIT)[0]!.items)).toEqual(new Map([['B', { count: 4, tooBig: false, split: true }]]));
    expect(batchProblems([{ batch: 'A' }, { batch: 'A' }, { batch: 'A' }, { batch: 'A' }, { batch: null }]).size).toBe(0);
  });
});

describe('fixBatch (BL-29)', () => {
  it('split: five items → 3 keep the letter, 2 get the next free letter, right after; nothing else changes', () => {
    const out = fixBatch({ backlog: BIG, batch: 'C', fix: 'split' });
    expect(ready(out.backlog)).toEqual(['DM-1:A', 'DM-2:C', 'DM-3:C', 'DM-4:C', 'DM-5:B', 'DM-6:B', 'DM-7:-']);
    expect(out.letter).toBe('B');
    expect(out.message).toBe('Batch C is split in two: Batch C has DM-2, DM-3, DM-4; Batch B has DM-5, DM-6.');
    expect(bodies(out.backlog)).toEqual(bodies(BIG));
    expect(head(out.backlog)).toBe(head(BIG));
    expect(tail(out.backlog)).toBe(tail(BIG));
    // The Batch line keeps its place under "In short".
    expect(out.backlog).toContain('### DM-5 — Title DM-5\n**In short:** DM-5 in plain words.\n**Batch:** B\nSpec text.');
    expect(batchProblems(parseBacklog(out.backlog)[0]!.items).size).toBe(0);
  });
  it('split: a batch also in two places comes out together', () => {
    const f = file(item('DM-1', 'C'), item('DM-2', 'C'), item('DM-3', 'A'), item('DM-4', 'C'), item('DM-5', 'C'), item('DM-6', 'C'), item('DM-7', 'C'));
    const out = fixBatch({ backlog: f, batch: 'c', fix: 'split' });
    expect(ready(out.backlog)).toEqual(['DM-1:C', 'DM-2:C', 'DM-4:C', 'DM-5:B', 'DM-6:B', 'DM-7:B', 'DM-3:A']);
  });
  it('together: the later items move up to sit after the first group, in their order; nothing else changes', () => {
    const out = fixBatch({ backlog: SPLIT, batch: 'B', fix: 'together' });
    expect(ready(out.backlog)).toEqual(['DM-1:B', 'DM-2:B', 'DM-4:B', 'DM-6:B', 'DM-3:A', 'DM-5:-']);
    expect(out.message).toBe('Batch B is in one place again.');
    expect(out.letter).toBeNull();
    expect(bodies(out.backlog)).toEqual(bodies(SPLIT));
    expect(head(out.backlog)).toBe(head(SPLIT));
    expect(tail(out.backlog)).toBe(tail(SPLIT));
  });
  it('keeps CRLF files CRLF', () => {
    const out = fixBatch({ backlog: SPLIT.replace(/\n/g, '\r\n'), batch: 'B', fix: 'together' });
    expect(out.backlog).not.toMatch(/[^\r]\n/);
  });
  it('refuses in plain words when there is nothing to fix', () => {
    expect(() => fixBatch({ backlog: SPLIT, batch: 'A', fix: 'together' })).toThrow('Batch A is already in one place.');
    expect(() => fixBatch({ backlog: SPLIT, batch: 'B', fix: 'split' })).toThrow('Batch B has 4 items: that already fits in one chat.');
    expect(() => fixBatch({ backlog: SPLIT, batch: 'Q', fix: 'split' })).toThrow('There is no Batch Q under Ready any more. Reload the page.');
    expect(() => fixBatch({ backlog: SPLIT, batch: 'B', fix: 'merge' as 'split' })).toThrow('"merge" is not a fix');
  });
});
