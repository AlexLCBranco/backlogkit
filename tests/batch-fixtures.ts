// Fixture repos for batches (BL-25, BL-26): alpha has batches A (2 items), B (1 stuck + 1 not), an item with no letter
// and a Held item; beta's Ready items all wait for alpha's items; gamma's waits for the owner's answer; delta has no plan.
import { loadAll } from '../lib/github.mjs';
import type { Data } from '../src/types';
import { mockGithub, projectsJson } from './fixtures';

const item = (id: string, title: string, ...lines: string[]) => `### ${id} — ${title}\n**In short:** ${title} in plain words.\n${lines.join('\n')}\n`;
const batch = (l: string) => `**Batch:** ${l}`;
const est = (t: string) => `**Estimate:** build ${t} · suite ~1 min`;

export const BATCH_FILES = {
  alpha: {
    'FEATURE_BACKLOG.md': [
      '# Feature backlog — alpha\n\n## Ready\n',
      item('AL-1', 'First of A', batch('A'), 'Text.', est('~10 min')),
      item('AL-2', 'Second of A', batch('A'), 'Text.', est('~20–30 min')),
      item('AL-3', 'Stuck in B', batch('B'), 'Blocked: which colour should it be?'),
      item('AL-4', 'Open in B', batch('B'), 'Text.'),
      item('AL-5', 'No letter', 'Text.'),
      '## Held (needs the owner\'s "go")\n',
      item('AL-6', 'Held one', batch('C'), 'Text.'),
    ].join('\n'),
  },
  beta: {
    'FEATURE_BACKLOG.md': [
      '## Ready\n',
      item('BE-1', 'Needs alpha B', batch('A'), 'Blocked: waits for alpha AL-4'),
      item('BE-2', 'Needs alpha A', batch('A'), 'Blocked: waits for alpha AL-1'),
    ].join('\n'),
  },
  gamma: { 'FEATURE_BACKLOG.md': ['## Ready\n', item('GA-1', 'Needs an answer', batch('A'), 'Blocked: big or small?')].join('\n') },
  delta: { 'BUILT.md': '# Built — delta\n\n## 2026-12-01\n- DE-1 — Done thing (v1.0.0)\n' },
};

/** lineTimes and now: BL-87, when each line of a repo's REPORTS.md was saved. */
export async function batchData(files: Record<string, Record<string, string>> = BATCH_FILES, { lineTimes, now }: { lineTimes?: Record<string, (string | null)[]>; now?: () => Date } = {}): Promise<Data> {
  const repos = Object.keys(files).map((name) => ({ name, backlog_changed: '2026-12-05T10:00:00Z' }));
  const { fetchImpl } = mockGithub({
    repos,
    files,
    lineTimes,
    projectsJson: projectsJson(repos.map((r) => ({ repo: r.name, description: `${r.name} app`, url: null, status: 'active', devices: null }))),
  });
  return (await loadAll({ token: 'test-token', fetchImpl, now })) as Data;
}

const moveItem = (id: string, ...rest: string[]) => [`### ${id} — Title ${id}`, `**In short:** ${id} in plain words.`, ...rest, 'Spec text.', ''].join('\n');
/** BL-27 / BL-28: a backlog with batches A and B, a no-letter item and a Held item (DM-3 waits for DM-1). */
export const MOVE_FILE = [
  '# Feature backlog — demo',
  '',
  'Intro text.',
  '',
  '## Ready',
  '',
  moveItem('DM-1', '**Batch:** A'),
  moveItem('DM-2', '**Batch:** A'),
  moveItem('DM-3', '**Batch:** B', 'Blocked: waits for DM-1'),
  moveItem('DM-4', '**Batch:** B'),
  moveItem('DM-5'),
  '',
  '## Held (needs the owner\'s "go")',
  '',
  moveItem('DM-6'),
].join('\n');

/** BL-28: Ready's items, one text each (A: DM-1 DM-2; B: DM-3 (waits for DM-1) DM-4; C: DM-7; DM-5 alone). */
export const ORDER_ITEMS = {
  'DM-1': moveItem('DM-1', '**Batch:** A'),
  'DM-2': moveItem('DM-2', '**Batch:** A'),
  'DM-3': moveItem('DM-3', '**Batch:** B', 'Blocked: waits for DM-1'),
  'DM-4': moveItem('DM-4', '**Batch:** B'),
  'DM-7': moveItem('DM-7', '**Batch:** C'),
  'DM-5': moveItem('DM-5'),
};
/** The backlog with Ready's items in the order `ids`. */
export const orderFile = (ids: (keyof typeof ORDER_ITEMS)[]) =>
  ['# Feature backlog — demo', '', '## Ready', '', ...ids.map((id) => ORDER_ITEMS[id]), '', '## Held', '', moveItem('DM-6')].join('\n');

/** BL-31: the gauntlet case of 2026-12-05. GT-14 (Batch A) waits only for GT-2, which has shipped: ready to go again.
 *  GT-15 still waits (for GT-9), GT-16 asks the owner something; C and D are open. */
export const GAUNTLET_FILES = {
  gauntlet: {
    'FEATURE_BACKLOG.md': [
      '# Feature backlog — gauntlet\n\n## Ready\n',
      item('GT-14', 'Ready again', batch('A'), 'Blocked: waits for GT-2'),
      item('GT-15', 'Still waits', batch('A'), 'Blocked: waits for GT-9'),
      item('GT-16', 'Asks the owner', batch('A'), 'Blocked: GT-2 shipped, but big or small?'),
      item('GT-6', 'Open in C', batch('C'), 'Text.'),
      item('GT-9', 'Open in D', batch('D'), 'Text.'),
    ].join('\n'),
    'BUILT.md': '# Built — gauntlet\n\n## 2026-12-04\n- GT-2 — Done thing (v1.0.0)\n',
  },
};
