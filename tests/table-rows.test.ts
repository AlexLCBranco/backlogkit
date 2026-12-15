// BL-51: selfchat's table rows (saved from selfchat's main on 2026-12-15): the card shows the Feature cell, the
// "**Batch:** A" at the end of the notes cell is the batch, and a "Blocked:" sentence in the cell is the Blocked note.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { firstSentence, parseBacklog, tableNotes } from '../lib/lists.mjs';
import { batchCopy, batchesOf, readyMembers } from '../src/batches';
import type { Project } from '../src/types';

const SC = readFileSync(new URL('./selfchat-backlog-2026-12-15.md', import.meta.url), 'utf8');
const ready = parseBacklog(SC).filter((s) => s.kind === 'ready').flatMap((s) => s.items);
const item = (id: string) => ready.find((i) => i.id === id)!;

describe("selfchat's table rows (BL-51)", () => {
  it('the card text is the Feature cell, never "Approved 2026-12-15."', () => {
    expect(['SC-40', 'SC-41', 'SC-42', 'SC-43'].map((id) => item(id).short)).toEqual([
      'Several pictures in one message',
      'Stickers on messages with pictures',
      'Chat powers: the batch tools belong to the Backlog chat only',
      'Bets chat: every NBA game of the day in the games row',
    ]);
  });

  it('reads the batch at the end of the notes cell and takes it out of the spec text', () => {
    expect(['SC-40', 'SC-41', 'SC-42', 'SC-43'].map((id) => item(id).batch)).toEqual(['A', 'A', 'B', 'C']);
    expect(item('SC-40').body).not.toContain('**Batch:**');
    expect(item('SC-40').body).toMatch(/^Approved 2026-12-15\. Owner: "i should be able/);
  });

  it('a "Blocked:" sentence in the cell is the Blocked note', () => {
    expect(item('SC-43').blocked).toBe(true);
    expect(item('SC-43').blockedNote).toEqual({ text: 'waits for bettracker BT-113.', date: null });
    expect(['SC-40', 'SC-41', 'SC-42'].map((id) => item(id).blocked)).toEqual([false, false, false]);
  });

  it('three sessions, and the top batch copy names SC-40 and SC-41', () => {
    const p = { repo: 'selfchat', planned: parseBacklog(SC) } as unknown as Project;
    const b = batchesOf(readyMembers(p));
    expect(b.map((x) => [x.letter, x.items.map((i) => i.id)])).toEqual([['A', ['SC-40', 'SC-41']], ['B', ['SC-42']], ['C', ['SC-43']]]);
    expect(batchCopy(b[0]!.letter, b[0]!.open, true, b[0]!.items[0]!.id)).toContain('Batch A: SC-40, SC-41');
  });

  it('a row with an "**In short:**" in its notes uses it; a row with no batch is a batch of its own', () => {
    const s = parseBacklog('## Ready\n\n| ID | Feature | Notes |\n|---|---|---|\n| XX-1 | Name | Approved. **In short:** The owner sees a thing. More text. **Batch:** b |\n| XX-2 | Other | Approved 2026-12-15. Just text. |\n');
    const [a, b] = s[0]!.items;
    expect([a!.short, a!.batch, b!.short, b!.batch, b!.blocked]).toEqual(['The owner sees a thing.', 'B', 'Other', null, false]);
  });

  it('tableNotes: "**Batch:**" only counts at the end of the cell', () => {
    expect(tableNotes('See **Batch:** A for that. More.').batch).toBeNull();
    expect(tableNotes('Text. **Batch:** C   ').batch).toBe('C');
    expect(tableNotes('Text. Blocked: is Batch B right? More.').blockedNote?.text).toBe('is Batch B right?');
  });

  it('firstSentence skips status stamps', () => {
    expect(firstSentence('Approved 2026-12-15. Real words.')).toBe('Real words.');
    expect(firstSentence('Approved. Candidate. 2026-12-15. Real.')).toBe('Real.');
    expect(firstSentence('Approved 2026-12-15.')).toBeNull();
  });

  it('"### " items are read as before', () => {
    const s = parseBacklog('## Ready\n\n### BL-1 — T\n**In short:** A.\n**Batch:** a\n\nBlocked: waits for x XX-1\n');
    expect(s[0]!.items[0]).toMatchObject({ short: 'A.', batch: 'A', blocked: true, blockedNote: { text: 'waits for x XX-1', date: null } });
  });
});
