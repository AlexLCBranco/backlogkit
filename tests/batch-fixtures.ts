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

export async function batchData(): Promise<Data> {
  const repos = Object.keys(BATCH_FILES).map((name) => ({ name, backlog_changed: '2026-12-05T10:00:00Z' }));
  const { fetchImpl } = mockGithub({
    repos,
    files: BATCH_FILES,
    projectsJson: projectsJson(repos.map((r) => ({ repo: r.name, description: `${r.name} app`, url: null, status: 'active', devices: null }))),
  });
  return (await loadAll({ token: 'test-token', fetchImpl })) as Data;
}
