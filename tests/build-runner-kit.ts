// What both build runner test files share (build-runner.test.ts, build-runner-list.test.ts): throwaway git repos (each with
// its own local "GitHub" bare repo) and a stub in place of `claude` (build-runner-stub.mjs). The real claude is never run.
// `root` and `stubLog` are new for every test.
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { claudeRunner, runAll, type RunnerConfig } from '../scripts/build-runner';

export const STUB = resolve(__dirname, 'build-runner-stub.mjs');
export let root: string;
export let stubLog: string;

export const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

/** A repo with a bare "origin" and a working folder on main holding the given lists. → the folder. */
export function makeRepo(name: string, backlog: string, built = '# Built\n'): string {
  const origin = join(root, `${name}-origin.git`);
  const folder = join(root, name);
  git(root, 'init', '-q', '--bare', '-b', 'main', origin);
  git(root, 'clone', '-q', origin, folder);
  git(folder, 'checkout', '-q', '-b', 'main');
  writeFileSync(join(folder, 'FEATURE_BACKLOG.md'), backlog);
  writeFileSync(join(folder, 'BUILT.md'), built);
  writeFileSync(join(folder, 'IDEAS.md'), '# Ideas\n');
  git(folder, 'add', '-A');
  git(folder, 'commit', '-qm', 'lists');
  git(folder, 'push', '-q', '-u', 'origin', 'main');
  return folder;
}

/** BL-71: saves files to the kit's runner-state branch on its "GitHub", from another clone (as the site does). Makes the branch the first time. */
export function pushState(files: Record<string, string>, message = 'run list') {
  const other = join(root, 'kit-other');
  if (!existsSync(other)) git(root, 'clone', '-q', join(root, 'kit-origin.git'), other);
  git(other, 'fetch', '-q', 'origin');
  if (git(other, 'ls-remote', '--heads', 'origin', 'runner-state')) git(other, 'checkout', '-q', '-B', 'runner-state', 'origin/runner-state');
  else {
    git(other, 'checkout', '-q', '--orphan', 'runner-state');
    git(other, 'rm', '-rqf', '.');
  }
  for (const [name, text] of Object.entries(files)) writeFileSync(join(other, name), text);
  git(other, 'add', '-A');
  git(other, 'commit', '-qm', message);
  git(other, 'push', '-q', 'origin', 'runner-state');
}

export const item = (id: string, batch: string | null, extra = '') => `### ${id} — Thing ${id}\n**In short:** It does ${id}.\n${batch ? `**Batch:** ${batch}\n` : ''}${extra}\nSpec.\n\n`;
export const backlogOf = (...items: string[]) => `# Feature backlog\n\n## Ready\n\n${items.join('')}## Held (needs the owner's "go")\n\n### ZZ-9 — Held thing\n**In short:** Never built.\n`;

export const run = async (repos: string[], mode: 'ship' | 'nothing' | 'limit', extra: Partial<RunnerConfig> = {}) => {
  process.env.STUB_MODE = mode;
  const lines: string[] = [];
  const config: RunnerConfig = { repos: repos.map((folder) => ({ folder })), claude: [process.execPath, STUB], ...extra };
  const sums = await runAll({ config, runClaude: claudeRunner(config, () => {}), log: (l) => lines.push(l) });
  return { sums, lines, prompts: existsSync(stubLog) ? readFileSync(stubLog, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as { cwd: string; args: string[] }) : [] };
};

beforeAll(() => {
  for (const [k, v] of Object.entries({ GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 'test@example.com', GIT_COMMITTER_NAME: 'test', GIT_COMMITTER_EMAIL: 'test@example.com' })) process.env[k] = v;
});
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'bk-runner-'));
  stubLog = join(root, 'prompts.log');
  process.env.STUB_LOG = stubLog;
});
afterAll(() => {
  delete process.env.STUB_MODE;
  delete process.env.STUB_LOG;
});
