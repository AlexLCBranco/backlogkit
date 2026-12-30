// BL-76: scripts/full-check.mjs (one full check on the PC at a time) with a throwaway lock file, never the real one, and
// scripts/check-copies.mjs (every repo's copy is the same).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, uptime } from 'node:os';
import { join, resolve } from 'node:path';
// @ts-expect-error a plain script with no types
import { chainRule, copyProblems, fromGitHub, runnerRule } from '../scripts/check-copies.mjs';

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

const start = (args: string[], repo = 'alpha', runner = false) => {
  const cwd = join(dir, repo); // not a git repo: the folder's name is the repo's
  mkdirSync(cwd, { recursive: true });
  const env: NodeJS.ProcessEnv = { ...process.env, FULL_CHECK_LOCK: lock, FULL_CHECK_POLL_MS: '50', FULL_CHECK_SAY_MS: '200', GIT_CEILING_DIRECTORIES: dir };
  delete env.FULL_CHECK_INSIDE; // this suite may itself run inside a full check
  delete env.BACKLOGKIT_RUNNER; // … or in a session the runner started
  if (runner) env.BACKLOGKIT_RUNNER = '1';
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
    const waiting = all.filter((r) => /waiting for/.test(r.out));
    expect(waiting).toHaveLength(2);
    for (const r of waiting) {
      expect(r.out).toContain(`waiting for the full check: ${first} has it, `);
      expect(r.out).toMatch(/Ended with exit code 0 after 0 min \(waited 0 min for \w+(, then \w+)?'s check\)\./);
      expect(r.out.match(/waiting for/g)!.length).toBeGreaterThan(1); // said again while it waits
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
    await until(() => w.out().includes('waiting for the full check: beta has it, you are next (0 min so far)'));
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
    expect(r.out).not.toContain('waiting');
  }, 60_000);

  it('no command, or a command not in one pair of quotes: says how to use it, runs nothing', async () => {
    for (const args of [[], ['npm', 'test'], ['--limit', 'x', 'npm test']]) expect(await start(args).ended).toMatchObject({ code: 2, out: expect.stringContaining('Use: node scripts/full-check.mjs') });
  }, 60_000);
});

describe('the line (BL-77)', () => {
  const queue = () => join(dir, 'home', 'full-check-queue');
  const tickets = () => (existsSync(queue()) ? readdirSync(queue()).filter((n) => n.endsWith('.ticket')) : []);
  const order = () => log().filter((l) => l.endsWith(' start')).map((l) => l.split(' ')[0]);
  const hold = () => writeFileSync(lock, lockOf(process.pid, boot())); // beta (this process) runs a check
  const ticket = (name: string, pid: number, b: number) => {
    mkdirSync(queue(), { recursive: true });
    writeFileSync(join(queue(), `${name}.ticket`), `pid ${pid}\nboot ${new Date(b).toISOString()}\nrepo ${name}\nsince 2026-01-01T00:00:00.000Z\nrunner no\n`);
  };
  /** Starts one that waits, and waits until it stands in line. */
  const waiter = async (repo: string, runner = false, ms = 100) => {
    const w = start([job(repo, ms)], repo, runner);
    await until(() => tickets().includes(`${w.child.pid}.ticket`));
    return w;
  };

  it('three waiters get the lock in the order they asked, and each says its place', async () => {
    hold();
    const all = [await waiter('one'), await waiter('two'), await waiter('three')];
    await until(() => all[2]!.out().includes('waiting for the full check: beta has it, 2 more ahead of you'));
    expect(all[1]!.out()).toContain('waiting for the full check: beta has it, 1 more ahead of you');
    expect(all[0]!.out()).toContain('waiting for the full check: beta has it, you are next');
    rmSync(lock);
    expect((await Promise.all(all.map((w) => w.ended))).map((r) => r.code)).toEqual([0, 0, 0]);
    expect(order()).toEqual(['one', 'two', 'three']);
    expect(tickets()).toEqual([]);
  }, 60_000);

  it('a late runner ticket passes two waiting ones started by hand, never the running check; runner tickets keep their own order', async () => {
    const running = start([job('running', 4_000)], 'running');
    await until(() => log().length === 1);
    const all = [await waiter('hand1'), await waiter('hand2'), await waiter('runner1', true), await waiter('runner2', true)];
    expect(log()).toEqual(['running start']);
    await Promise.all([running, ...all].map((w) => w.ended));
    expect(log().slice(0, 2)).toEqual(['running start', 'running end']);
    expect(order()).toEqual(['running', 'runner1', 'runner2', 'hand1', 'hand2']);
  }, 60_000);

  it('a dead waiter’s ticket, one from before the PC’s last start and an unreadable one are dropped, and the line moves on', async () => {
    ticket('dead', await deadPid(), boot());
    ticket('old', process.pid, boot() - 3_600_000);
    writeFileSync(join(queue(), 'junk.ticket'), '');
    hold();
    const killed = await waiter('killed');
    const next = start([job('next', 0)], 'next');
    await until(() => next.out().includes('1 more ahead of you'));
    killed.child.kill('SIGKILL');
    await killed.ended;
    rmSync(lock);
    expect((await next.ended).code).toBe(0);
    expect(order()).toEqual(['next']);
    expect(tickets()).toEqual([]);
  }, 60_000);

  it('a live ticket ahead is respected even while nobody has the lock; without the runner it would be a newcomer’s', async () => {
    ticket('ahead', process.pid, boot());
    const w = start([job('late', 0)], 'late');
    await until(() => w.out().includes('waiting for the full check: nobody has it right now, 1 more ahead of you'));
    expect(log()).toEqual([]);
    rmSync(join(queue(), 'ahead.ticket'));
    expect((await w.ended).code).toBe(0);
  }, 60_000);

  it('20 rounds of two repos asking again and again never leave a third one waiting more than two turns', async () => {
    hold();
    let left = 20;
    const again = async (repo: string, first: ReturnType<typeof start>) => {
      await first.ended;
      while (left-- > 0) await start([job(repo, 20)], repo).ended;
    };
    const a = await waiter('a', false, 20);
    const b = await waiter('b', false, 20);
    const loops = [again('a', a), again('b', b)];
    let third = await waiter('third', false, 20);
    rmSync(lock);
    const turns: number[] = [];
    while (left > 0) {
      await third.ended;
      turns.push(0);
      const from = order().length;
      third = start([job('third', 20)], 'third');
      await until(() => tickets().length > 0 || order().length > from);
    }
    await Promise.all([...loops, third.ended]);
    const o = order();
    expect(o.length).toBeGreaterThanOrEqual(22);
    expect(turns.length).toBeGreaterThan(3);
    const at = o.flatMap((r, i) => (r === 'third' ? [i] : []));
    expect(at[0]).toBeLessThanOrEqual(2);
    // from the moment it stands in line at most two others go first; one more may start while it is still starting up
    for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]! - 1).toBeLessThanOrEqual(3);
  }, 110_000);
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

  it('BL-84: the build runner’s rule in CLAUDE.md is read as one bullet, and a repo without it is named', async () => {
    const own = runnerRule(readFileSync(resolve(__dirname, '../CLAUDE.md'), 'utf8'))!;
    expect(own).toMatch(/^- The build runner's sessions[\s\S]*none of the named items can be built\.$/);
    expect(runnerRule(`# X\r\n${own.replace(/\n/g, '\r\n')}\r\n- Next rule\r\n`)).toBe(own);
    expect(runnerRule('# X\n- Next rule\n')).toBeNull();
    expect(await copyProblems(own, async () => null, ['alpha'], 'rule')).toEqual(['alpha has no rule: copy it from backlogkit.']);
  });

  it('with no token it reads the raw address, which has no limit of 60 reads an hour; with one, the API', async () => {
    const asked: string[] = [];
    const fetchImpl = (async (url: string) => (asked.push(url), new Response('text'))) as unknown as typeof fetch;
    expect(await fromGitHub('alpha', 'CLAUDE.md', { token: '', fetchImpl })).toBe('text');
    await fromGitHub('alpha', 'CLAUDE.md', { token: 't', fetchImpl });
    expect(asked).toEqual(['https://raw.githubusercontent.com/AlexLCBranco/alpha/main/CLAUDE.md', 'https://api.github.com/repos/AlexLCBranco/alpha/contents/CLAUDE.md?ref=main']);
  });

  it('BL-86: the chain message’s rule is read as one bullet too, and names the exact lines backlogkit reads (BL-87)', () => {
    const md = readFileSync(resolve(__dirname, '../CLAUDE.md'), 'utf8');
    const own = chainRule(md)!;
    expect(own).toMatch(/^- The chain message[\s\S]*\("built none" when none was\)\.$/);
    expect(own).toContain('## <YYYY-MM-DD> — Chain started: Batch A, Batch Q, BD-9');
    expect(runnerRule(md)).not.toContain('chain message');
    expect(chainRule('# X\n- Next rule\n')).toBeNull();
  });
});
