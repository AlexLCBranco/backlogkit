// BL-27: changing an item's batch, as a text edit of FEATURE_BACKLOG.md.
import { describe, expect, it } from 'vitest';
import { setBatch } from '../lib/moves.mjs';
import { parseBacklog } from '../lib/lists.mjs';
import { MOVE_FILE as FILE } from './batch-fixtures';

const ready = (text: string) => parseBacklog(text).find((s) => s.kind === 'ready')!.items.map((i) => `${i.id}:${i.batch ?? '-'}`);
/** The file with one item's whole text cut out, to compare "everything else". */
const without = (text: string, id: string) => {
  const ls = text.split('\n');
  const start = ls.findIndex((l) => l.startsWith(`### ${id} — `));
  let end = start + 1;
  while (end < ls.length && !/^##/.test(ls[end]!)) end++;
  while (!ls[end - 1]!.trim()) end--;
  return [...ls.slice(0, start), ...ls.slice(end + 1)].join('\n');
};

describe('setBatch (BL-27)', () => {
  it('into an existing batch: after its last item, the letter replaced, every other byte the same', () => {
    const out = setBatch({ backlog: FILE, id: 'DM-1', batch: 'B' });
    expect(ready(out.backlog)).toEqual(['DM-2:A', 'DM-3:B', 'DM-4:B', 'DM-1:B', 'DM-5:-']);
    expect(out.backlog).toContain('### DM-1 — Title DM-1\n**In short:** DM-1 in plain words.\n**Batch:** B\nSpec text.\n\n### DM-5');
    expect(without(out.backlog, 'DM-1')).toBe(without(FILE, 'DM-1'));
    expect(out.message).toBe('DM-1 is now in Batch B.');
    expect(out.letter).toBe('B');
  });
  it('a no-letter item into a batch: the line goes right under "In short"', () => {
    const out = setBatch({ backlog: FILE, id: 'DM-5', batch: 'a' });
    expect(ready(out.backlog)).toEqual(['DM-1:A', 'DM-2:A', 'DM-5:A', 'DM-3:B', 'DM-4:B']);
    expect(out.backlog).toContain('### DM-5 — Title DM-5\n**In short:** DM-5 in plain words.\n**Batch:** A\nSpec text.\n\n### DM-3');
    expect(without(out.backlog, 'DM-5')).toBe(without(FILE, 'DM-5'));
    // The section's end is kept: two blank lines before Held, as in the file.
    expect(out.backlog).toContain('**Batch:** B\nSpec text.\n\n\n## Held');
  });
  it('new batch: the next free letter, at the bottom of Ready', () => {
    const out = setBatch({ backlog: FILE, id: 'DM-2', batch: 'new' });
    expect(ready(out.backlog)).toEqual(['DM-1:A', 'DM-3:B', 'DM-4:B', 'DM-5:-', 'DM-2:C']);
    expect(out.message).toBe('DM-2 is now in a new batch, Batch C.');
    expect(without(out.backlog, 'DM-2')).toBe(without(FILE, 'DM-2'));
  });
  it('the next free letter skips used ones (and Held letters do not count)', () => {
    const f = FILE.replace('**Batch:** B', '**Batch:** C').replace('**Batch:** B', '**Batch:** C').replace('### DM-6 — Title DM-6\n', '### DM-6 — Title DM-6\n**Batch:** B\n');
    expect(setBatch({ backlog: f, id: 'DM-5', batch: 'new' }).letter).toBe('B');
    const g = FILE.replace(/\*\*Batch:\*\* A/g, '**Batch:** C');
    expect(setBatch({ backlog: g, id: 'DM-5', batch: 'new' }).letter).toBe('A');
    // An item alone in its batch can get its own letter back as the free one.
    expect(setBatch({ backlog: FILE.replace(/\*\*Batch:\*\* A/g, '**Batch:** D'), id: 'DM-4', batch: 'new' }).letter).toBe('A');
  });
  it('none: the line removed, at the bottom of Ready', () => {
    const out = setBatch({ backlog: FILE, id: 'DM-3', batch: 'none' });
    expect(ready(out.backlog)).toEqual(['DM-1:A', 'DM-2:A', 'DM-4:B', 'DM-5:-', 'DM-3:-']);
    expect(out.backlog).toContain('### DM-3 — Title DM-3\n**In short:** DM-3 in plain words.\nBlocked: waits for DM-1\nSpec text.\n\n\n## Held');
    expect(out.message).toBe('DM-3 is now on its own (not in a batch).');
  });
  it('keeps CRLF files CRLF', () => {
    const out = setBatch({ backlog: FILE.replace(/\n/g, '\r\n'), id: 'DM-1', batch: 'B' });
    expect(out.backlog).not.toMatch(/[^\r]\n/);
  });
  it('refuses in plain words: Held item, unknown item, same batch, a letter not used, a bad batch', () => {
    expect(() => setBatch({ backlog: FILE, id: 'DM-6', batch: 'A' })).toThrow('DM-6 is waiting for your OK, so it cannot be in a batch yet. Give it your OK first.');
    expect(() => setBatch({ backlog: FILE, id: 'DM-9', batch: 'A' })).toThrow(/DM-9 is not in FEATURE_BACKLOG.md any more/);
    expect(() => setBatch({ backlog: FILE, id: 'DM-1', batch: 'A' })).toThrow('DM-1 is already in Batch A.');
    expect(() => setBatch({ backlog: FILE, id: 'DM-5', batch: 'none' })).toThrow('DM-5 is already on its own (not in a batch).');
    expect(() => setBatch({ backlog: FILE, id: 'DM-1', batch: 'Q' })).toThrow('There is no Batch Q under Ready. Pick "New batch" instead.');
    expect(() => setBatch({ backlog: FILE, id: 'DM-1', batch: 'AB' })).toThrow(/is not a batch/);
  });
});
