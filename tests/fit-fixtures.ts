// BL-91: a full site for the walk over every page at the owner's window sizes: as many projects as he has, names and
// sentences as long as his, every kind of line on the run list, a run that ended and one that is going.
import { loadAll } from '../lib/github.mjs';
import { runnerStatusText, type RunnerStatus, type StatusLine } from '../lib/runner-status.mjs';
import { runnerCheckText } from '../lib/runner-check.mjs';
import type { Data } from '../src/types';
import { CK_BACKLOG, CK_BUILT, CK_SITES } from './both-sites-fixtures';
import { mockGithub, projectsJson } from './fixtures';

export const FIT_NOW = new Date('2027-01-01T15:00:10');
const at = (hhmm: string) => new Date(`2027-01-01T${hhmm}:00`).toISOString();
const LONG = 'A "Board" button next to a tournament in the Tennis Slate opens that tournament\'s own board: its draw, its matches of the day, and room to write';
const item = (id: string, title: string, ...lines: string[]) => `### ${id} — ${title}\n**In short:** ${title}.\n${lines.join('\n')}\n`;
const est = '**Estimate:** build ~60–120 min · suite ~30 min';

/** The header line that says these numbers were never built, so the "Lists" line on Home has a few problems, not hundreds. */
const dropped = (prefix: string, upTo: number) => `Dropped: ${Array.from({ length: upTo }, (_, n) => `${prefix}-${n + 1} (test)`).join(', ')}\n\n`;

const FILES: Record<string, Record<string, string>> = {
  gauntlet: {
    'FEATURE_BACKLOG.md': [
      dropped('GT', 155),
      '## Ready\n',
      item('GT-157', LONG, '**Batch:** Q', 'Spec text.', est),
      item('GT-158', 'A board for one tennis match, with the two players side by side on top and the rest free to write on', '**Batch:** Q', 'Spec text.', est),
      item('GT-159', 'The ladder board keeps its colours', '**Batch:** R', 'Spec text.'),
      item('GT-160', 'Football cards show the stadium', '**Batch:** R', 'Blocked: waits for bettracker BT-361'),
      item('GT-161', 'An item with no letter', 'Spec text.'),
      item('GT-162', 'The Library opens on the last board', '**Batch:** S', 'Blocked: (1) which board is "the last one" when two were open at the same time on two screens? (2) Should an empty board count?'),
      '## Held (needs the owner\'s "go")\n',
      item('GT-170', 'Backups can be named', 'Spec text.'),
    ].join('\n'),
    'BUILT.md': '# Built\n\n## 2027-01-01\n- GT-156 — Combined Slate: football is the small cards three across again, with bets, eyes and the note (v0.70.0) (took 61 min, suite 20 min)\n  In the NBA + Football Slate each football match is a small card again.\n',
    'IDEAS.md': `# Ideas\n\n- I-16 — ${LONG}; the owner: "preparing for scenarios, what happens when they go double big" (2026-12-21) [why: decision]\n- I-17 — Search past boards (2026-12-22) [why: waiting]\n- I-18 — A paid feed of odds (2026-12-22)\n`,
    'REPORTS.md': '# Reports\n\n## 2027-01-01 — Batch T: GT-150, GT-151, GT-152, GT-153, GT-154, GT-155, GT-156, GT-157, GT-158, GT-159\n\n**Built** ten items.\n',
    'GO_PUBLIC.md': `Public name: The Gauntlet (working name; a web search that day found no site with that name)\nStatus: getting there\n\n## Steps\n\n- [ ] Owner: ${LONG} [notes: Why go]\n- [ ] Claude Code: run \`gh variable set AUTO_PUBLISH --body off\` on launch day\n- [x] Owner: pick a name\n\n## Why go\n\nBecause it is ready.\n`,
  },
  bettracker: {
    'FEATURE_BACKLOG.md': [dropped('BT', 357), '## Ready\n', ...[358, 359, 360, 361].map((n) => item(`BT-${n}`, `Bet thing ${n}`, '**Batch:** I', 'Spec text.', est))].join('\n'),
    'REPORTS.md': '# Reports\n\n## 2027-01-01 — Moved the tests around and fixed the flaky marquee check in the morning run\n\nText.\n',
  },
  'statmuse-builder': { 'FEATURE_BACKLOG.md': [dropped('SM', 48), '## Ready\n', item('SM-50', 'The builder stays usable in a half-screen window', '**Batch:** B', 'Spec text.')].join('\n'), 'BUILT.md': '# Built\n\n## 2026-12-31\n- SM-49 — Older (v0.62.0)\n' },
  calendarkit: { 'FEATURE_BACKLOG.md': dropped('CK', 189) + CK_BACKLOG, 'BUILT.md': CK_BUILT, 'SITES.md': CK_SITES, 'IDEAS.md': '# Ideas\n\n- I-1 — Old idea (2026-11-01)\n' },
  rotationkit: { 'BUILT.md': '# Built\n', 'SITES.md': 'Private: https://rot.example.com\nPublic: not live yet\n\n## Only on the private site\n- On a player\'s page, the big rotation bars: twice as tall and as wide as the page, with a line at halftime\n\n## Only on the public site\n- nothing\n\n## Different on each site\n- nothing\n' },
  footykit: { 'FEATURE_BACKLOG.md': `${dropped('FK', 162)}## Ready\n`, 'BUILT.md': '# Built\n\n## 2026-12-31\n- FK-164 — Narrow windows and split screen (v0.171.0)\n' },
  ...Object.fromEntries(['halftime-timer', 'excalidraw-slideshow', 'boardkit', 'linkkit', 'selfchat', 'tenniskit', 'rankkit', 'vennkit'].map((r) => [r, { 'IDEAS.md': '# Ideas\n\n- I-1 — A small idea (2026-12-01) [why: later]\n' }])),
  treekit: { 'FEATURE_BACKLOG.md': '## Ready\n\n### TR-1 — Ghost\n**In short:** A ghost walks.\n' },
};

const line = (repo: string, letter: string | null, ids: string[], state: StatusLine['state'], detail: string | null, guess: number | null = null, took: number | null = null): StatusLine => ({ entry: { repo, letter, ids }, state, detail, guess, took });
const SAID = 'I stopped because two tests failed on a clean tree, and the fix needs a file this batch may not touch';
const ended: RunnerStatus = {
  state: 'ended', startedAt: at('01:00'), updatedAt: at('09:16'), endedAt: at('09:16'), timeoutMinutes: 180,
  lines: [
    line('bettracker', 'I', ['BT-358', 'BT-359', 'BT-360', 'BT-361'], 'built', '0.403.0', 60, 98),
    line('footykit', 'B', ['FK-164'], 'built', '0.171.0', 60, 168),
    line('statmuse-builder', 'B', ['SM-50'], 'stopped', SAID, 60, 3),
    line('gauntlet', 'Q', ['GT-157', 'GT-158'], 'skipped', 'It is stuck: GT-157 waits for TK-21, which is in no project.', 60, 0),
  ],
};
const running: RunnerStatus = {
  ...ended, state: 'running', startedAt: at('12:00'), updatedAt: at('14:30'), endedAt: null,
  lines: [ended.lines[0]!, ended.lines[2]!, line('gauntlet', 'Q', ['GT-157', 'GT-158'], 'building', at('14:30'), 90), line('gauntlet', 'R', ['GT-159'], 'waiting', null, 40)],
};
const LIST = ['- bettracker Batch I: BT-358, BT-359, BT-360, BT-361', '- footykit Batch B: FK-164', '- statmuse-builder Batch B: SM-50', '- gauntlet Batch Q: GT-157, GT-158', '- gauntlet Batch R: GT-159', '- gauntlet GT-161', '- gauntlet Batch S: GT-162'];

export async function fitData(run: 'ended' | 'running' = 'ended'): Promise<Data> {
  const names = Object.keys(FILES);
  const backlogkit = {
    'RUN_LIST.md': `# Run list\n\n${LIST.join('\n')}\n`,
    'RUNNER_STATUS.md': runnerStatusText(run === 'ended' ? ended : running),
    'RUNNER_CHECK.md': runnerCheckText({ checkedAt: at('00:44'), model: { text: 'Opus 5.5', state: 'accepted' }, listed: ['gauntlet'], button: true, repos: [{ repo: 'gauntlet', state: 'ready' }] }),
    'UNASSIGNED_IDEAS.md': '# Unassigned\n\n- U-1 — An idea for no project yet (2026-12-01)\n',
  };
  const { fetchImpl } = mockGithub({
    repos: [...names, 'backlogkit'].map((name) => ({ name, backlog_changed: '2026-12-31T10:00:00Z' })),
    files: { ...FILES, backlogkit },
    projectsJson: projectsJson([...names, 'backlogkit'].map((repo) => ({
      repo, description: `${repo}: whiteboard with live widgets, and the home of the other apps' pages`, url: `https://${repo}-home.example.com/some/page`, status: repo === 'treekit' ? 'dead' : repo === 'vennkit' ? 'paused' : 'active', devices: ['desktop', 'mobile'],
      ...(repo === 'treekit' ? { killedBy: 'Linkkit does all of it now, and does it better.', diedOn: '2026-12-09' } : {}),
    }))),
  });
  return (await loadAll({ token: 'tok', fetchImpl, now: () => FIT_NOW })) as Data;
}
