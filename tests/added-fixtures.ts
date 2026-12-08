// BL-41: "this morning" (what the daily snapshot saw) and "now" for two repos, built with the real generator and loader.
import { loadAll } from '../lib/github.mjs';
import { allIdeas } from '../lib/added.mjs';
// @ts-expect-error plain JS script, no types
import { allBacklog, allBuilt } from '../scripts/all-built.mjs';
import type { Data } from '../src/types';
import { mockGithub, projectsJson, type Files } from './fixtures';

export const SNAPSHOT_AT = '2026-12-08T09:17:00Z';
const ENTRIES = projectsJson([
  { repo: 'bettracker', description: null, url: null, status: 'active', devices: null },
  { repo: 'gauntlet', description: null, url: null, status: 'active', devices: null },
]);
const REPOS = [{ name: 'bettracker' }, { name: 'gauntlet' }];

export const MORNING: Files = {
  bettracker: {
    'FEATURE_BACKLOG.md': 'Item IDs are BT-1.\n\n## Ready\n\n### BT-2 — Old plan\n**In short:** Old.\n\n### BT-3 — Moves to built\n**In short:** Soon built.\n',
    'BUILT.md': '# Built\n\n## 2026-12-01\n- BT-1 — Old built (v1.0.0)\n',
    'IDEAS.md': '# Ideas\n\n- I-1 — Old idea [why: later]\n',
  },
  gauntlet: { 'FEATURE_BACKLOG.md': 'Item IDs are GT-1.\n\n## Ready\n\n### GT-1 — Old gauntlet plan\n**In short:** Old.\n' },
};

export const NOW: Files = {
  bettracker: {
    'FEATURE_BACKLOG.md':
      'Item IDs are BT-1.\n\n## Ready\n\n### BT-2 — Old plan\n**In short:** Old.\n\n### BT-4 — New plan\n**In short:** New.\n\n## Held (needs the owner\'s "go")\n\n### BT-6 — New held plan\n**In short:** New, held.\n',
    'BUILT.md': '# Built\n\n## 2026-12-08\n- BT-5 — New and already built (v1.2.0)\n- BT-3 — Moves to built (v1.1.0)\n\n## 2026-12-01\n- BT-1 — Old built (v1.0.0)\n',
    'IDEAS.md': '# Ideas\n\n- I-1 — Old idea [why: later]\n- I-2 — New idea (2026-12-08) [why: later]\n',
  },
  gauntlet: { 'FEATURE_BACKLOG.md': 'Item IDs are GT-1.\n\n## Ready\n\n### GT-1 — Old gauntlet plan\n**In short:** Old.\n\n### GT-2 — New gauntlet plan\n**In short:** New.\n' },
};

const load = (files: Files, snapshotAt?: string, fails = {}) => loadAll({ token: 'tok', fetchImpl: mockGithub({ repos: REPOS, files, fails, projectsJson: ENTRIES, snapshotAt }).fetchImpl }) as Promise<Data>;

/** The three snapshot files as the daily run writes them from `files`. */
export async function snapshotOf(files: Files, fails = {}): Promise<Record<string, string>> {
  const d = await load(files, undefined, fails);
  return { 'ALL_BACKLOG.md': allBacklog(d), 'ALL_BUILT.md': allBuilt(d), 'ALL_IDEAS.md': allIdeas(d) };
}

/** What the site gets now. `snapshot`: the snapshot files in this repo ({} = none; default = this morning's). */
export async function addedData({ now = NOW, snapshot, at = SNAPSHOT_AT }: { now?: Files; snapshot?: Record<string, string>; at?: string } = {}): Promise<Data> {
  return load({ ...now, backlogkit: snapshot ?? (await snapshotOf(MORNING)) }, at);
}
