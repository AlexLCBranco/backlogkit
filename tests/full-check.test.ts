// BL-76: scripts/full-check.mjs (one full check on the PC at a time) with a throwaway lock file, never the real one, and
// scripts/check-copies.mjs (every repo's copy is the same).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, uptime } from 'node:os';
import { join, resolve } from 'node:path';
// @ts-expect-error a plain script with no types
import { copyProblems } from '../scripts/check-copies.mjs';

const SCRIPT = resolve(__dirname, '../scripts/full-check.mjs');
let dir: string;
let lock: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'bk-full-'));
  lock = join(dir, 'home', 'full-check.lock');
  mkdirSync(join(dir, 'home'));
  // what the wrapped command does: writes when it starts and ends; "hang" stays for a minute
  writeFileSync(join(dir, 'job.mjs'), `import { appendFileSync } from 'node:fs'
const [name, ms, code] = process.argv.slice(2)
appendFileSync('log.txt', name + ' start\\n')
setTimeout(() => { appendFileSync('log.txt', name + ' end\\n'); process.exit(Number(code ?? 0)) }, Number(ms))
`);
});
afterEach(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));

const start = (args: string[], repo = 'alpha') => {
  const cwd = join(dir, repo); // not a git repo: the folder's name is the repo's
  mkdirSync(cwd, { recursive: true });
  const env: NodeJS.ProcessEnv = { ...process.env, FULL_CHECK_LOCK: lock, FULL_CHECK_POLL_MS: '50', FULL_CHECK_SAY_MS: '200', GIT_CEILING_DIRECTORIES: dir };
  delete env.FULL_CHECK_INSIDE; // this suite may itself run inside a full check
  const child = spawn(process.execPath, [SCRIPT, ...args], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (out += d));
  const ended = new Promise<{ code: number | null; out: string }>((done) => child.on('close', (code) => done({ code, out })));
  return { child, ended, out: () => out };
};
const job = (name: string, ms: number, code = 0) => `cd .. && node job.mjs ${name} ${ms} ${code}`;
const log = () => (existsSync(join(dir, 'log.txt')) ? readFileSync(join(dir, 'log.txt'), 'utf8').trim().split('\n') : []);
const until = async (ok: () => boolean) => {
  for (let i = 0; i < 400 && !ok(); i++) await new Promise((r) => setTimeout(r, 50));
  expect(ok()).toBe(true);
};
const lockOf = (pid: number, boot: number) => `pid ${pid}\nboot ${new Date(boot).toISOString()}\nrepo beta\nsince x\n`;
const boot = () => Date.now() - uptime() * 1000;
const deadPid = async () => {
  const c = spawn(process.execPath, ['-e', '0']);
  await new Promise((r) => c.on('close', r));
  return c.pid!;
};

describe('one full check at a time (BL-76)', () => {
  it('three started together run one after the other; the ones that wait say for which repo, and for how long at the end', async () => {
    const all = await Promise.all(['alpha', 'beta', 'gamma'].map((r) => start([job(r, 600)], r).ended));
    expect(all.map((r) => r.code)).toEqual([0, 0, 0]);
    const l = log();
    expect(l).toHaveLength(6);
    for (let i = 0; i < 6; i += 2) expect(l[i + 1]).toBe(l[i]!.replace('start', 'end')); // never two at once
    const first = l[0]!.split(' ')[0]!;
    const waiting = all.filter((r) => /Waiting for/.test(r.out));
    expect(waiting).toHaveLength(2);
    for (const r of waiting) {
      expect(r.out).toContain(`Waiting for ${first}'s full check to end (0 min so far).`);
      expect(r.out).toMatch(/Ended with exit code 0 after 0 min \(waited 0 min for \w+(, then \w+)?'s check\)\./);
      expect(r.out.match(/Waiting for/g)!.length).toBeGreaterThan(1); // said again while it waits
    }
    expect(existsSync(lock)).toBe(false);
  }, 60_000);

  it('a lock left by a dead process, from before the PC’s last start, or unreadable is taken over, by one of two at a time', async () => {
    for (const text of [lockOf(await deadPid(), boot()), lockOf(process.pid, boot() - 3_600_000), '']) {
      rmSync(join(dir, 'log.txt'), { force: true });
      writeFileSync(lock, text);
      const two = await Promise.all(['a', 'b'].map((r) => start([job(r, 200)], r).ended));
      expect(two.map((r) => r.code)).toEqual([0, 0]);
      const l = log();
      expect(l).toHaveLength(4);
      expect(l[1]).toBe(l[0]!.replace('start', 'end'));
    }
  }, 60_000);

  it('a lock of a running process holds', async () => {
    writeFileSync(lock, lockOf(process.pid, boot()));
    const w = start([job('alpha', 0)]);
    await until(() => w.out().includes("Waiting for beta's full check"));
    expect(log()).toEqual([]);
    rmSync(lock);
    expect((await w.ended).code).toBe(0);
  }, 60_000);

  it('the command fails: its exit code comes back and the lock is freed', async () => {
    const r = await start([job('alpha', 0, 7)]).ended;
    expect(r.code).toBe(7);
    expect(existsSync(lock)).toBe(false);
  }, 60_000);

  it('at the limit the command and what it started are stopped, and the lock is freed; waiting does not count', async () => {
    writeFileSync(lock, lockOf(process.pid, boot()));
    const w = start(['--limit', '0.05', job('alpha', 8_000)]); // 3 s
    await new Promise((r) => setTimeout(r, 4_000)); // longer than the limit, only waiting
    expect(w.child.exitCode).toBeNull();
    rmSync(lock);
    const r = await w.ended;
    expect(r.code).toBe(124);
    expect(r.out).toContain('Stopped: it was still running after 0.05 min.');
    expect(existsSync(lock)).toBe(false);
    await new Promise((x) => setTimeout(x, 6_000));
    expect(log()).toEqual(['alpha start']); // the job itself was stopped too
  }, 60_000);

  it('the script itself is stopped: the next one gets the lock', async () => {
    const a = start([job('alpha', 1_500)]);
    await until(() => log().length === 1);
    a.child.kill();
    await a.ended;
    const r = await start([job('beta', 0)], 'beta').ended;
    expect(r.code).toBe(0);
    expect(log()).toContain('beta end');
  }, 60_000);

  it('a wrapped command inside a wrapped command does not wait for itself', async () => {
    const r = await start([`node "${SCRIPT}" "node -e 0"`]).ended;
    expect(r.code).toBe(0);
    expect(r.out).not.toContain('Waiting');
  }, 60_000);

  it('no command, or a command not in one pair of quotes: says how to use it, runs nothing', async () => {
    for (const args of [[], ['npm', 'test'], ['--limit', 'x', 'npm test']]) expect(await start(args).ended).toMatchObject({ code: 2, out: expect.stringContaining('Use: node scripts/full-check.mjs') });
  }, 60_000);
});

describe('every repo’s copy is the same (BL-76)', () => {
  it('names a copy that differs, is missing or can’t be read; line endings do not count', async () => {
    const copies: Record<string, string | null> = { same: 'a\r\nb\r\n', other: 'a\nc\n', none: null };
    const readCopy = async (r: string) => {
      if (!(r in copies)) throw new Error('GitHub answered 500');
      return copies[r];
    };
    expect(await copyProblems('a\nb\n', readCopy, ['same', 'other', 'none', 'down'])).toEqual([
      "other's scripts/full-check.mjs is not the same as backlogkit's: copy it again.",
      'none has no scripts/full-check.mjs: copy it from backlogkit.',
      "down's scripts/full-check.mjs could not be read: GitHub answered 500",
    ]);
    expect(await copyProblems('a\nb\n', readCopy, ['same'])).toEqual([]);
  });
});
