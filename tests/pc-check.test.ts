// BL-58: the PC line in the Run list box (src/pcCheck.ts), RUNNER_CHECK.md read by the loader, and the build skip.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseRunnerCheck, runnerCheckText, type CheckInput } from '../lib/runner-check.mjs';
import { PC_NO_CHECK, checkedWhen, pcLines } from '../src/pcCheck';
import { decide, onlyRunList } from '../scripts/ignore-build.mjs';
import { changesNeedBump } from '../scripts/check-version';
import { batchData, BATCH_FILES } from './batch-fixtures';

const at = (h: number, m = 0, day = 15) => new Date(2026, 11, day, h, m);
const check = (repos: CheckInput['repos'], when = at(21, 40), button = false) =>
  parseRunnerCheck(runnerCheckText({ checkedAt: when.toISOString(), model: { text: 'Opus 5.5, Medium', state: 'accepted' }, listed: repos.map((r) => r.repo), button, repos }))!;

describe('PC line (pcLines)', () => {
  const now = at(22, 5);
  it('ready for every repo on the list, with the time', () => {
    expect(pcLines(check([{ repo: 'footykit', state: 'ready' }, { repo: 'gauntlet', state: 'ready' }]), ['footykit', 'gauntlet', 'footykit'], now)).toEqual([
      { text: 'PC ready for every repo on the list · checked today 21:40', warn: false },
    ]);
  });
  it('not ready: one warning line per repo with a problem, with the reason', () => {
    const c = check([{ repo: 'footykit', state: 'ready' }, { repo: 'selfchat', state: 'no-config' }, { repo: 'gauntlet', state: 'dirty' }]);
    expect(pcLines(c, ['footykit', 'selfchat', 'gauntlet'], now)).toEqual([
      { text: "PC not ready: selfchat: no folder in the runner's config · checked today 21:40", warn: true },
      { text: 'gauntlet: changes not committed, the runner will skip it and look again at the end · checked today 21:40', warn: true }, // BL-79
    ]);
    expect(pcLines(check([{ repo: 'gauntlet', state: 'branch' }]), ['gauntlet'], now)[0]!.text).toBe('gauntlet: not on main, the runner will skip it and look again at the end · checked today 21:40');
    expect(pcLines(check([{ repo: 'gauntlet', state: 'missing' }]), ['gauntlet'], now)[0]!.text).toMatch(/^PC not ready: gauntlet: the folder does not exist/);
  });
  it('BL-64: a not-committed folder lists its changed files (15 at most, then the count), read back from the file', () => {
    const files = Array.from({ length: 17 }, (_, i) => `?? f${i + 1}.txt`);
    const c = check([{ repo: 'gauntlet', state: 'dirty', files: [' M src/App.tsx', ...files] }]);
    const [line] = pcLines(c, ['gauntlet'], now);
    expect(line!.text).toBe('gauntlet: changes not committed, the runner will skip it and look again at the end · checked today 21:40');
    expect(line!.filesHead).toBe('Commit or remove these changed files in gauntlet, and the runner builds it in its turn:');
    expect(line!.files).toEqual([' M src/App.tsx', ...files.slice(0, 14), 'and 3 more']);
    // a ready repo gets no file lines, and files are only written for a not-committed folder
    expect(runnerCheckText({ checkedAt: at(21).toISOString(), model: { text: 'x', state: 'default' }, listed: [], button: false, repos: [{ repo: 'a', state: 'branch', files: ['?? x'] }] })).not.toContain('changed:');
  });

  it('a repo on the list the check did not cover: "not checked yet"', () => {
    expect(pcLines(check([{ repo: 'footykit', state: 'ready' }]), ['footykit', 'calendarkit'], now)).toEqual([
      { text: 'calendarkit: not checked yet. Run the check. · last checked today 21:40', warn: true },
    ]);
  });
  it('a repo that is fine but not on the list now does not count; backlogkit never counts', () => {
    expect(pcLines(check([{ repo: 'footykit', state: 'ready' }, { repo: 'boardkit', state: 'dirty' }]), ['footykit', 'backlogkit'], now)[0]!.text).toBe('PC ready for every repo on the list · checked today 21:40');
  });
  it('no file yet: says how to check', () => {
    expect(pcLines(null, ['footykit'], now)).toEqual([{ text: PC_NO_CHECK, warn: true }]);
    expect(PC_NO_CHECK).toBe('The PC has not been checked yet. Run scripts\\build-runner.cmd --check, or just start a run.');
  });
  it('an old check: "2 days ago", in the warning style', () => {
    expect(pcLines(check([{ repo: 'footykit', state: 'ready' }], at(9, 0, 13)), ['footykit'], now)).toEqual([{ text: 'PC ready for every repo on the list · checked 2 days ago', warn: true }]);
    expect(checkedWhen(at(23, 0, 14).toISOString(), now)).toEqual({ text: 'yesterday 23:00', old: false });
    expect(checkedWhen(at(21, 0, 14).toISOString(), now)).toEqual({ text: '1 day ago', old: true });
  });
  it('an empty run list: when it was checked, nothing else to say', () => {
    expect(pcLines(check([{ repo: 'footykit', state: 'ready' }]), [], now)).toEqual([{ text: 'PC checked today 21:40 · the run list is empty', warn: false }]);
  });
});

describe('RUNNER_CHECK.md in the /api/projects answer', () => {
  it('read in the same answer; no file → null', async () => {
    const text = runnerCheckText({ checkedAt: '2026-12-15T21:40:00.000Z', model: { text: 'Opus 5.5', state: 'accepted' }, listed: ['alpha'], button: true, repos: [{ repo: 'alpha', state: 'branch' }] });
    const d = await batchData({ ...BATCH_FILES, backlogkit: { 'RUNNER_CHECK.md': text } });
    expect(d.runnerCheck).toEqual({ checkedAt: '2026-12-15T21:40:00.000Z', model: 'Opus 5.5', modelState: 'accepted', listed: ['alpha'], button: true, repos: [{ repo: 'alpha', state: 'branch', reason: 'the folder is not on main' }] });
    expect((await batchData(BATCH_FILES)).runnerCheck).toBeNull();
  });
  it('a file with no time is not a check', () => {
    expect(parseRunnerCheck('# Runner check\n- alpha: ready\n')).toBeNull();
  });
});

describe('a commit that only changes RUNNER_CHECK.md', () => {
  it('does not redeploy the site, run CI or need a version bump', () => {
    expect(onlyRunList(['RUNNER_CHECK.md'])).toBe(true);
    expect(onlyRunList(['RUNNER_CHECK.md', 'RUN_LIST.md'])).toBe(true);
    expect(onlyRunList(['RUNNER_CHECK.md', 'src/App.tsx'])).toBe(false);
    expect(changesNeedBump(['RUNNER_CHECK.md'])).toBe(false);
    const dir = mkdtempSync(join(tmpdir(), 'bk-check-'));
    const git = (...a: string[]) => execFileSync('git', a, { cwd: dir, stdio: 'ignore', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' } });
    git('init', '-q');
    writeFileSync(join(dir, 'a.txt'), '1');
    git('add', '-A');
    git('commit', '-qm', 'code');
    writeFileSync(join(dir, 'RUNNER_CHECK.md'), 'Checked: now\n');
    git('add', '-A');
    git('commit', '-qm', 'check');
    expect(decide({}, dir)).toBe(0);
  });
  it('CI skips it', async () => {
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('.github/workflows/ci.yml', 'utf8')).toContain("paths-ignore: ['RUN_LIST.md', 'RUNNER_CHECK.md', 'RUNNER_STATUS.md']");
  });
});
