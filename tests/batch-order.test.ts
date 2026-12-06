// BL-28: choosing which batch runs next, as a text edit of FEATURE_BACKLOG.md.
import { describe, expect, it } from 'vitest';
import { orderBatch, ordinal } from '../lib/moves.mjs';
import { orderFile } from './batch-fixtures';

const FILE = orderFile(['DM-1', 'DM-2', 'DM-3', 'DM-4', 'DM-7', 'DM-5']);
const run = (batch: string, to: 'top' | 'up' | 'down', file = FILE) => orderBatch({ backlog: file, batch, to });

describe('orderBatch (BL-28)', () => {
  it('top: the batch moves as one block to the top of Ready; nothing else changes', () => {
    const out = run('C', 'top');
    expect(out.backlog).toBe(orderFile(['DM-7', 'DM-1', 'DM-2', 'DM-3', 'DM-4', 'DM-5']));
    expect(out.message).toBe('Batch C runs next.');
    expect(out.warnings).toEqual([]);
  });
  it('up: one place, whole blocks; warns when an item now comes before what it waits for', () => {
    const out = run('b', 'up');
    expect(out.backlog).toBe(orderFile(['DM-3', 'DM-4', 'DM-1', 'DM-2', 'DM-7', 'DM-5']));
    expect(out.message).toBe('Batch B runs next.');
    expect(out.warnings).toEqual(['DM-3 waits for DM-1 (Batch A). It will be skipped if Batch B runs first.']);
  });
  it('down: one place; the place is said as "2nd", "3rd"...', () => {
    const out = run('A', 'down');
    expect(out.backlog).toBe(orderFile(['DM-3', 'DM-4', 'DM-1', 'DM-2', 'DM-7', 'DM-5']));
    expect(out.message).toBe('Batch A is now 2nd.');
    expect(out.warnings).toEqual(['DM-3 waits for DM-1 (Batch A). It will be skipped if Batch B runs first.']);
    expect(run('C', 'down').backlog).toBe(orderFile(['DM-1', 'DM-2', 'DM-3', 'DM-4', 'DM-5', 'DM-7']));
  });
  it('a no-letter item moves as a batch of its own, named by its ID', () => {
    const out = run('DM-5', 'up');
    expect(out.backlog).toBe(orderFile(['DM-1', 'DM-2', 'DM-3', 'DM-4', 'DM-5', 'DM-7']));
    expect(out.message).toBe('DM-5 (built alone) is now 3rd.');
  });
  it('up / down skip a batch whose items are all blocked (no chat builds it)', () => {
    const f = orderFile(['DM-1', 'DM-2', 'DM-3', 'DM-7', 'DM-5']); // B is only DM-3, which is blocked
    expect(run('C', 'up', f).backlog).toBe(orderFile(['DM-7', 'DM-1', 'DM-2', 'DM-3', 'DM-5']));
    expect(run('C', 'up', f).message).toBe('Batch C runs next.');
  });
  it('refuses in plain words: up on the first, down on the last, top on the first, unknown batch', () => {
    expect(() => run('A', 'up')).toThrow('Batch A is already first.');
    expect(() => run('A', 'top')).toThrow('Batch A is already first.');
    expect(() => run('DM-5', 'down')).toThrow('DM-5 (built alone) is already last.');
    expect(() => run('Q', 'up')).toThrow('Batch Q is not under Ready any more. Reload the page.');
    expect(() => run('A', 'left' as 'up')).toThrow(/is not a place/);
  });
  it('keeps CRLF files CRLF', () => {
    expect(run('C', 'top', FILE.replace(/\n/g, '\r\n')).backlog).toBe(orderFile(['DM-7', 'DM-1', 'DM-2', 'DM-3', 'DM-4', 'DM-5']).replace(/\n/g, '\r\n'));
  });
  it('ordinal', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd']);
  });
});

describe('orderBatch knows items that are ready to go again (BL-31)', () => {
  // B holds only DM-3, blocked; when what it waits for has shipped, a chat builds B, so ▲ on C moves past it.
  const file = orderFile(['DM-3', 'DM-7']);
  it('without them, a batch whose items are all blocked is passed over', () => {
    expect(() => orderBatch({ backlog: file, batch: 'C', to: 'up' })).toThrow('Batch C is already first.');
  });
  it('with them, it counts as a batch a chat builds', () => {
    const out = orderBatch({ backlog: file, batch: 'C', to: 'up', ready: ['DM-3'] });
    expect(out.backlog).toBe(orderFile(['DM-7', 'DM-3']));
    expect(out.message).toBe('Batch C runs next.');
    expect(orderBatch({ backlog: file, batch: 'B', to: 'down', ready: ['DM-3'] }).message).toBe('Batch B is now 2nd.');
  });
});
