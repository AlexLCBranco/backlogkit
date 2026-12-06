// BL-25: batches, the way Claude Code reads them (each repo's CLAUDE.md, "Batches").
import { beforeAll, describe, expect, it } from 'vitest';
import { batchesOf, batchMessage, batchName, projectBatchLine, readyMembers, sessionsLeft } from '../src/batches';
import { boardItems } from '../src/board';
import { buildOrder } from '../src/order';
import type { Data, Project } from '../src/types';
import { batchData } from './batch-fixtures';

let data: Data;
const proj = (repo: string) => data.projects.find((p) => p.repo === repo) as Project;
beforeAll(async () => {
  data = await batchData();
});

describe('batches of a project (BL-25)', () => {
  it('groups, their order, the next session, the sessions count and the copied messages', () => {
    const b = batchesOf(readyMembers(proj('alpha')));
    expect(b.map((x) => [x.letter, x.items.map((i) => i.id), x.open.map((i) => i.id), x.top, x.message])).toEqual([
      ['A', ['AL-1', 'AL-2'], ['AL-1', 'AL-2'], true, 'Build the backlog.'],
      ['B', ['AL-3', 'AL-4'], ['AL-4'], false, 'Build Batch B.'],
      [null, ['AL-5'], ['AL-5'], false, 'Build AL-5.'],
    ]);
    expect(sessionsLeft(b)).toBe(3);
    expect(projectBatchLine(b)).toBe('4 items · 3 sessions');
    expect(b.map(batchName)).toEqual(['Batch A · 2 items', 'Batch B · 1 item', 'No batch yet · built alone']);
  });

  it('Held items have no batch, even with a Batch line', () => {
    const items = boardItems(data, 'name-asc', null).filter((i) => i.repo === 'alpha');
    expect(items.map((i) => [i.id, i.batch])).toEqual([
      ['AL-1', 'A'],
      ['AL-2', 'A'],
      ['AL-3', 'B'], // stuck, but it keeps its letter
      ['AL-4', 'B'],
      ['AL-5', null],
      ['AL-6', null],
    ]);
    expect(buildOrder(data).held.find((r) => r.item.id === 'AL-6')?.item.batch).toBeNull();
    expect(buildOrder(data).rounds.flat().find((i) => i.id === 'AL-1')?.batch).toBe('A');
  });

  it('when every item of batch A is blocked, B is the top batch', () => {
    const members = readyMembers(proj('alpha')).map((i) => (i.batch === 'A' ? { ...i, blocked: true } : i));
    const b = batchesOf(members);
    expect(b.filter((x) => x.top).map((x) => x.letter)).toEqual(['B']);
    expect(b.map((x) => x.message)).toEqual(['Build Batch A.', 'Build the backlog.', 'Build AL-5.']);
    expect(sessionsLeft(b)).toBe(2);
  });

  it('a batch whose items are not together is still one batch, placed where its first item is', () => {
    const m = (id: string, batch: string | null, blocked = false) => ({ key: id, id, batch, blocked });
    const b = batchesOf([m('X-1', 'A'), m('X-2', null), m('X-3', 'A'), m('X-4', 'B', true)]);
    expect(b.map((x) => [x.key, x.items.map((i) => i.id)])).toEqual([
      ['batch:A', ['X-1', 'X-3']],
      ['item:X-2', ['X-2']],
      ['batch:B', ['X-4']],
    ]);
    expect(sessionsLeft(b)).toBe(2);
    expect(batchesOf([m('X-1', 'A', true)]).some((x) => x.top)).toBe(false);
  });

  it('a no-letter item at the top copies "Build the backlog."', () => {
    expect(batchMessage(null, 'X-2', true)).toBe('Build the backlog.');
    expect(batchMessage(null, 'X-2', false)).toBe('Build X-2.');
  });
});
