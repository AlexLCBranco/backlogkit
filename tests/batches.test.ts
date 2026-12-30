// BL-25: batches, the way Claude Code reads them (each repo's CLAUDE.md, "Batches").
import { beforeAll, describe, expect, it } from 'vitest';
import { batchCopy, chainCopy, batchesOf, batchMessage, batchName, batchPlaces, projectBatchLine, pruneStarted, readyMembers, sessionsLeft, sessionsPlan, startedText, waitReason } from '../src/batches';
import { codeIndex } from '../src/waits';
import { boardItems } from '../src/board';
import { buildOrder } from '../src/order';
import type { Data, Project } from '../src/types';
import { GAUNTLET_FILES, batchData } from './batch-fixtures';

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
    expect(b.map(batchName)).toEqual(['Batch A · 2 items', 'Batch B · 1 item', 'Not in a batch yet · gets its own session']);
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

describe('Sessions to run (BL-26)', () => {
  it('one row per project with a top batch: label, items, time, copy text and what it unblocks', () => {
    const { rows } = sessionsPlan(data, 'name-asc');
    expect(rows).toEqual([
      {
        key: 'alpha:A',
        repo: 'alpha',
        letter: 'A',
        label: 'Batch A',
        items: [
          { id: 'AL-1', text: 'First of A in plain words.' },
          { id: 'AL-2', text: 'Second of A in plain words.' },
        ],
        skips: [],
        message: 'Build the backlog.',
        copy: 'Build the backlog. BacklogKit says the top batch is Batch A: AL-1, AL-2. If you read a different top batch or different items on main, build nothing and tell me the difference.',
        time: 'about 30–40 min',
        unblocks: ['beta BE-2'],
        ids: ['AL-1', 'AL-2'],
        why: 'First in this project’s plan',
      },
    ]);
  });

  it('"Nothing to run yet": what unblocks each stuck project, in plain words', () => {
    const { waiting } = sessionsPlan(data, 'name-asc');
    expect(waiting).toEqual([
      {
        repo: 'beta',
        reasons: [
          { id: 'BE-1', text: 'waits for alpha AL-4 → run alpha Batch B first', stuckCard: null },
          { id: 'BE-2', text: 'waits for alpha AL-1 → run alpha Batch A first', stuckCard: null },
        ],
      },
      { repo: 'gamma', reasons: [{ id: 'GA-1', text: 'needs your answer', stuckCard: 'stuck-gamma-GA-1' }] },
    ]); // delta has nothing planned: not listed
  });

  it('rows follow the page sort and the chosen projects; no time unless every item has an estimate', () => {
    const extra: Data = structuredClone(data);
    const gamma = extra.projects.find((p) => p.repo === 'gamma')!;
    gamma.planned[0]!.items.push({ ...gamma.planned[0]!.items[0]!, id: 'GA-2', title: 'Open', short: null, blocked: false, blockedNote: null, batch: 'B', estimate: null });
    expect(sessionsPlan(extra, 'name-desc').rows.map((r) => [r.repo, r.label, r.message, r.time])).toEqual([
      ['gamma', 'Batch B', 'Build the backlog.', null],
      ['alpha', 'Batch A', 'Build the backlog.', 'about 30–40 min'],
    ]);
    expect(sessionsPlan(extra, 'name-asc', ['gamma']).rows.map((r) => r.repo)).toEqual(['gamma']);
    expect(sessionsPlan(extra, 'name-asc', ['gamma']).waiting).toEqual([]);
  });

  it('other reasons: Held, an idea, nowhere, everything shipped', () => {
    const index = codeIndex(data);
    const r = (blockedText: string) => waitReason(data, index, 'beta', { id: 'BE-9', blockedText }).text;
    expect(r('waits for AL-6')).toBe('waits for alpha AL-6 → give it your OK first');
    expect(r('waits for ZZ-1')).toBe('waits for ZZ-1, which is in no project');
    expect(r('waits for AL-5')).toBe('waits for alpha AL-5 → run alpha AL-5 first');
  });

  it('a "Started" tick stays while any of its items is planned, and clears when they are all gone', () => {
    const tick = { at: '2026-12-05T21:00:00Z', repo: 'alpha', ids: ['AL-1', 'AL-2'] };
    expect(pruneStarted({ 'alpha:A': tick }, data)).toEqual({ 'alpha:A': tick });
    const gone: Data = structuredClone(data);
    gone.projects.find((p) => p.repo === 'alpha')!.planned[0]!.items.splice(0, 2);
    expect(pruneStarted({ 'alpha:A': tick }, gone)).toEqual({});
    expect(startedText('2026-12-05T21:40:00', new Date('2026-12-05T23:00:00'))).toBe('Started 21:40');
    expect(startedText('2026-12-04T21:40:00', new Date('2026-12-05T23:00:00'))).toBe('Started 4 Dec, 21:40');
  });
});

// BL-31: an item whose Blocked line only names items that have all shipped ("Ready to go again") is built by the
// next chat: Claude Code unblocks it at the start of the run. The gauntlet case of 2026-12-05.
describe('items ready to go again count as not blocked (BL-31)', () => {
  const FILES = GAUNTLET_FILES;
  let g: Data;
  beforeAll(async () => {
    g = await batchData(FILES);
  });

  it('Sessions to run: the next session is Batch A, with the ready item in its list; the others are skipped', () => {
    const row = sessionsPlan(g, 'name-asc').rows[0]!;
    expect([row.label, row.message, row.items.map((i) => i.id), row.skips]).toEqual(['Batch A', 'Build the backlog.', ['GT-14'], ['GT-15', 'GT-16']]);
  });

  it('the batches on the page: A is next, C 2nd, D 3rd; A counts its one item', () => {
    const items = boardItems(g, 'name-asc', null).filter((i) => i.section === 'ready');
    expect(items.map((i) => [i.id, i.readyAgain])).toEqual([['GT-14', true], ['GT-15', false], ['GT-16', false], ['GT-6', false], ['GT-9', false]]);
    const b = batchesOf(items);
    expect(b.filter((x) => x.top).map((x) => x.letter)).toEqual(['A']);
    expect([...batchPlaces(b).values()]).toEqual(['Next session', '2nd', '3rd']);
    expect(b.map(batchName)).toEqual(['Batch A · 1 item', 'Batch C · 1 item', 'Batch D · 1 item']);
    expect(projectBatchLine(b)).toBe('3 items · 3 sessions');
  });

  it('without the shipped item, A is skipped as before and C is next', () => {
    const files = { gauntlet: { 'FEATURE_BACKLOG.md': FILES.gauntlet['FEATURE_BACKLOG.md'] } };
    return batchData(files).then((d) => {
      expect(sessionsPlan(d, 'name-asc').rows[0]!.label).toBe('Batch C');
    });
  });
});

// BL-36: the copied text names the batch and the IDs the site expects, so a chat that reads others stops.
describe('what the batch buttons copy (BL-36)', () => {
  const END_TOP = 'If you read a different top batch or different items on main, build nothing and tell me the difference.';
  const END = 'If you read different items on main, build nothing and tell me the difference.';
  it('top batch, other batches, no-letter items; blocked items are left out', () => {
    const b = batchesOf(readyMembers(proj('alpha')));
    expect(b.map((x) => x.copy)).toEqual([
      `Build the backlog. BacklogKit says the top batch is Batch A: AL-1, AL-2. ${END_TOP}`,
      `Build Batch B. BacklogKit says Batch B is AL-4. ${END}`, // AL-3 is blocked: the chat skips it
      `Build AL-5. BacklogKit says AL-5 is built alone (no batch). ${END}`,
    ]);
    expect(b.map((x) => x.message)).toEqual(['Build the backlog.', 'Build Batch B.', 'Build AL-5.']); // the labels stay short
  });
  it('a no-letter item on top: "the next item is BD-1 (no batch)"', () => {
    expect(batchCopy(null, [{ id: 'BD-1' }], true, 'BD-1')).toBe(`Build the backlog. BacklogKit says the next item is BD-1 (no batch). ${END_TOP}`);
  });
  it('the gauntlet case: the ready-again item is in, the blocked ones are out (BL-31)', async () => {
    const row = sessionsPlan(await batchData(GAUNTLET_FILES), 'name-asc').rows[0]!;
    expect(row.copy).toBe(`Build the backlog. BacklogKit says the top batch is Batch A: GT-14. ${END_TOP}`);
  });
});

describe('the message that builds every waiting batch (BL-86)', () => {
  const m = (id: string, batch: string | null, blocked = false) => ({ key: id, id, batch, blocked, title: id });
  const TAIL = "For each one start a fresh sub-agent that builds exactly that batch by this repo's rules (its own full check, one push, its report) and wait for it. Build nothing yourself. After each one, read its report. Stop the chain at the first batch that was stopped, failed its check or built nothing, and tell me which and why. If main shows different batches or items than these, build nothing and tell me the difference.";
  it('names every batch and ID in order; a blocked batch in the middle is left out, and said so', () => {
    const b = batchesOf([m('BT-1', 'A'), m('BT-2', 'A'), m('BT-3', 'B', true), m('BT-4', 'Q'), m('BT-5', 'Q', true), m('BT-6', null)]);
    expect(chainCopy(b)).toBe(
      `Build these batches one after another: Batch A: BT-1, BT-2. Batch Q: BT-4. BT-6 (in no batch, built by itself). Left out because they are stuck: BT-3 (Batch B), BT-5 (Batch Q). ${TAIL}`,
    );
  });
  it('nothing stuck: no "left out" sentence', () => {
    expect(chainCopy(batchesOf([m('BT-272', 'A'), m('BT-273', 'A'), m('BT-278', 'Q')]))).toBe(`Build these batches one after another: Batch A: BT-272, BT-273. Batch Q: BT-278. ${TAIL}`);
  });
  it('fewer than two batches waiting: no message', () => {
    expect(chainCopy([])).toBeNull();
    expect(chainCopy(batchesOf([m('BT-1', 'A'), m('BT-2', 'B', true)]))).toBeNull();
  });
});
