// @vitest-environment node
// BL-72: a push that only changes list files starts no Vercel deployment; anything else starts exactly one.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { LIST_FILES, needsDeploy, startDeploy } from '../scripts/deploy.mjs';
import { changedFiles } from '../scripts/ignore-build.mjs';

describe('BL-72: which pushes deploy', () => {
  it('only list files → no deploy', () => {
    expect(LIST_FILES).toEqual(['FEATURE_BACKLOG.md', 'BUILT.md', 'IDEAS.md', 'UNASSIGNED_IDEAS.md', 'REPORTS.md', 'ALL_BUILT.md', 'ALL_BACKLOG.md', 'ALL_IDEAS.md']);
    for (const f of LIST_FILES) expect(needsDeploy([f])).toBe(false);
    expect(needsDeploy(LIST_FILES)).toBe(false);
  });

  it('any other file, a mix, an empty or unreadable list → deploy', () => {
    for (const f of ['src/App.tsx', 'projects.json', 'README.md', 'docs/BUILT.md', 'built.md']) expect(needsDeploy([f])).toBe(true);
    expect(needsDeploy(['BUILT.md', 'src/App.tsx'])).toBe(true);
    expect(needsDeploy([])).toBe(true);
    expect(needsDeploy(null)).toBe(true);
  });

  it('reads every commit of the push, and a code file renamed to a list file still deploys', () => {
    const dir = mkdtempSync(join(tmpdir(), 'deploy-'));
    const git = (...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const commit = (file: string, text: string) => {
      writeFileSync(join(dir, file), text);
      git('add', '-A');
      git('commit', '-qm', file);
      return git('rev-parse', 'HEAD');
    };
    try {
      git('init', '-q');
      const start = commit('app.ts', 'one\ntwo\nthree\n');
      const code = commit('app.ts', 'one\ntwo\nthree\nfour\n');
      commit('IDEAS.md', 'idea\n');
      expect(needsDeploy(changedFiles(start, dir))).toBe(true); // code, then a list, in one push
      expect(needsDeploy(changedFiles(code, dir))).toBe(false); // the list alone
      const before = git('rev-parse', 'HEAD');
      git('mv', 'app.ts', 'BUILT.md');
      git('commit', '-qm', 'rename');
      expect(needsDeploy(changedFiles(before, dir))).toBe(true);
      expect(needsDeploy(changedFiles('0'.repeat(40), dir))).toBe(true); // GitHub's "no earlier commit"
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('calls the hook once; a missing hook or a refusal fails', async () => {
    const ok = vi.fn(async () => ({ ok: true, status: 201 }));
    await startDeploy('https://hook.test/x', ok);
    expect(ok).toHaveBeenCalledTimes(1);
    await expect(startDeploy('', ok)).rejects.toThrow('VERCEL_DEPLOY_HOOK is missing');
    const no = vi.fn(async () => ({ ok: false, status: 404 }));
    await expect(startDeploy('https://hook.test/x', no)).rejects.toThrow('HTTP 404');
    expect(no).toHaveBeenCalledTimes(1);
  });

  it("Vercel's own deployments are off for main", () => {
    expect(JSON.parse(readFileSync('vercel.json', 'utf8')).git.deploymentEnabled).toEqual({ main: false, 'runner-state': false });
  });
});
