// BL-78: the PC's real full-check lock and line are never looked at (this suite itself runs inside a full check).
vi.hoisted(() => {
  process.env.FULL_CHECK_LOCK = `${process.env.TEMP ?? '/tmp'}/bk-runner-no-check-${process.pid}/full-check.lock`;
});
// The build runner, second file (the first: build-runner.test.ts): the run list, the PC check, the Start button, standing in
// line for the full check, and reading the plans.
import { describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseRunList } from '../lib/run-list.mjs';
import { SELF_REFUSAL } from '../src/runList';
import { RUN_LIST_EMPTY, checkModelPart, dryRunList, fileList, lastLine, pcCheck, readRunList, runList, runListSummary } from '../scripts/build-runner';
import { BUTTON_SCHEME, buttonCommand, buttonRegistered, buttonSetUp, installButton, removeButton, runLock, runnerCmd } from '../scripts/build-runner';
import { readLock } from '../scripts/build-runner';
import { lockText as checkLockText } from '../scripts/full-check.mjs';
import { lookAtLine, newWait, runnerText } from '../scripts/build-runner';
import { parseRunnerCheck, runnerCheckText } from '../lib/runner-check.mjs';
import { changedNotes, lineNotes } from '../src/runStatus';
import { parseRunnerStatus, runnerStatusText, scrub } from '../lib/runner-status.mjs';
import { claudeExec, claudeRunner, runAll, type RunnerConfig } from '../scripts/build-runner';
import { STUB, root, stubLog, git, makeRepo, pushState, item, backlogOf, run } from './build-runner-kit';

describe('build runner: reading the plans never disturbs a folder somebody works in', () => {
  it('side by side: while beta’s session works, alpha’s loop reads beta’s newest main but leaves its FETCH_HEAD and origin/main alone', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A'), item('AL-2', 'B', 'Blocked: waits for beta BE-7\n')));
    const b = makeRepo('beta', backlogOf(item('BE-1', 'A')));
    process.env.STUB_MODE = 'ship';
    const config: RunnerConfig = { repos: [a, b].map((folder) => ({ folder })), claude: [process.execPath, STUB], parallel: true };
    const real = claudeRunner(config, () => {});
    const state = () => [git(b, 'rev-parse', 'origin/main'), existsSync(join(b, '.git', 'FETCH_HEAD')) ? readFileSync(join(b, '.git', 'FETCH_HEAD'), 'utf8') : null];
    const told: string[] = [];
    let betaWorks!: () => void;
    let alphaDone!: () => void;
    const working = new Promise<void>((ok) => (betaWorks = ok));
    const done = new Promise<void>((ok) => (alphaDone = ok));
    let before: unknown;
    let after: unknown;
    const sums = await runAll({
      config,
      log: (l) => {
        if (l.startsWith('alpha: Done')) alphaDone();
      },
      runClaude: async (folder, prompt, ms, step, stop) => {
        told.push(prompt);
        if (folder === resolve(b)) {
          // beta's session: its folder must stay as it is until alpha's loop has read every plan and ended
          before = state();
          const other = join(root, 'beta-other');
          git(root, 'clone', '-q', join(root, 'beta-origin.git'), other);
          writeFileSync(join(other, 'BUILT.md'), '# Built\n\n## 2026-12-14\n- BE-7 — Beta thing (v2.0.0)\n');
          git(other, 'commit', '-qam', 'BE-7');
          git(other, 'push', '-q', 'origin', 'main');
          betaWorks();
          await done;
          after = state();
          git(b, 'pull', '-q', '--ff-only', 'origin', 'main'); // takes BE-7 in, so its own BUILT.md line does not conflict
        } else await working;
        return real(folder, prompt, ms, step, stop);
      },
    });
    expect(after).toEqual(before);
    expect(told.some((t) => t.includes('AL-2'))).toBe(true); // alpha saw beta's push all the same
    expect(sums.map((s) => [s.repo, s.built.length]).sort()).toEqual([['alpha', 2], ['beta', 1]]);
  }, 120_000);
});

// ---- BL-55: the run list ----

describe('build runner: the run list (BL-55)', () => {
  const runL = async (repos: string[], listText: string, extra: Record<string, string> = {}) => {
    process.env.STUB_MODE = 'ship';
    for (const [k, v] of Object.entries(extra)) process.env[k] = v;
    const lines: string[] = [];
    const config: RunnerConfig = { repos: repos.map((folder) => ({ folder })), claude: [process.execPath, STUB] };
    try {
      const res = await runList({ config, runClaude: claudeRunner(config, () => {}), log: (l) => lines.push(l), list: parseRunList(listText) });
      const prompts = existsSync(stubLog) ? readFileSync(stubLog, 'utf8').trim().split('\n').filter(Boolean).map((l) => (JSON.parse(l) as { cwd: string; args: string[] })) : [];
      return { res, lines, prompts, told: prompts.map((p) => `${p.cwd.split(/[\\/]/).pop()}: ${p.args.at(-1)}`) };
    } finally {
      for (const k of Object.keys(extra)) delete process.env[k];
    }
  };
  const three = () => backlogOf(item('AL-1', 'A'), item('AL-2', 'B'), item('AL-3', 'C'));

  it('builds only the listed batches, in list order, across two repos; a batch that is not the top gets "Build Batch X." with its IDs', async () => {
    const a = makeRepo('alpha', three());
    const b = makeRepo('beta', backlogOf(item('BE-1', 'A'), item('BE-2', 'B')));
    const { res, told } = await runL([a, b], '# Run list\n\n- beta Batch B: BE-2\n- alpha Batch A: AL-1\n- beta Batch A: BE-1\n');
    expect(told).toEqual([
      `beta: ${runnerText('Build Batch B. BacklogKit says Batch B is BE-2.', ['BE-2'])}`,
      `alpha: ${runnerText('Build the backlog. BacklogKit says the top batch is Batch A: AL-1.', ['AL-1'])}`,
      `beta: ${runnerText('Build the backlog. BacklogKit says the top batch is Batch A: BE-1.', ['BE-1'])}`,
    ]);
    expect(res.entries.map((e) => `${e.label}: ${e.outcome}`)).toEqual(['beta · Batch B · BE-2: built', 'alpha · Batch A · AL-1: built', 'beta · Batch A · BE-1: built']);
    const backlog = readFileSync(join(a, 'FEATURE_BACKLOG.md'), 'utf8');
    expect(backlog).toContain('AL-2'); // not on the list: never built
    expect(backlog).toContain('AL-3');
    expect(runListSummary(res)).toBe('Run list\n  1. beta · Batch B · BE-2: built (BE-2 v1.0.1)\n  2. alpha · Batch A · AL-1: built (AL-1 v1.0.1)\n  3. beta · Batch A · BE-1: built (BE-1 v1.0.2)');
  }, 90_000);

  it('a no-letter item on the list gets "Build <ID>." unless it is the top batch', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A'), item('AL-4', null)));
    const { told } = await runL([a], '- alpha AL-4\n');
    expect(told).toEqual([`alpha: ${runnerText('Build AL-4. BacklogKit says AL-4 is built alone (no batch).', ['AL-4'])}`]);
  }, 60_000);

  it('built and stuck entries are skipped with a line saying so; the rest is built', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A'), item('AL-2', 'B', 'Blocked: which colour do you want?\n')), '# Built\n\n## 2026-12-14\n- AL-9 — Old thing (v0.9.0)\n');
    const { res, told, lines } = await runL([a], '- alpha Batch Z: AL-9\n- alpha Batch B: AL-2\n- alpha Batch A: AL-1\n');
    expect(told).toHaveLength(1);
    expect(res.entries.map((e) => [e.outcome, e.why])).toEqual([
      ['skipped', 'already built (v0.9.0).'],
      ['skipped', 'It is stuck: AL-2 needs your answer.'],
      ['built', 'AL-1 v1.0.2'], // the stub's version counts BUILT.md's lines
    ]);
    expect(lines).toContain('1. alpha · Batch Z · AL-9: skipped: already built (v0.9.0).');
  }, 60_000);

  it('BL-64: a repo with no folder in the config, or not a clean clone on main, skips only its own entries; the rest is built', async () => {
    const a = makeRepo('alpha', three());
    const missing = await runL([a], '- alpha Batch A: AL-1\n- gamma Batch A: GA-1\n');
    expect(missing.prompts).toHaveLength(1);
    expect(missing.res.started).toBe(true);
    expect(missing.lines).toContain('Skipped, the other repos go on: gamma has no folder in build-runner.config.json. Add it, like { "folder": "C:\\\\Users\\\\you\\\\gamma" }.');
    expect(missing.res.entries.map((e) => [e.outcome, e.why])).toEqual([
      ['built', 'AL-1 v1.0.1'],
      ['skipped', "gamma: no folder in the runner's config"],
    ]);
    expect(runListSummary(missing.res).split('\n').at(-1)).toBe('What to do: gamma: add its folder to build-runner.config.json. Then start the runner again to build gamma.');
    const b = makeRepo('beta', backlogOf(item('BE-1', 'A')));
    git(b, 'checkout', '-q', '-b', 'side');
    const branch = await runL([b], '- beta Batch A: BE-1\n');
    expect(branch.prompts).toHaveLength(1); // still only alpha's session from before: none for beta
    expect(branch.lines).toContain('Nothing started: beta: The folder is on branch "side", not main. Switch it to main and start again.');
    expect(runListSummary(branch.res)).toBe('Run list: Nothing started.\n  1. beta · Batch A · BE-1: skipped: beta: the folder is not on main\nWhat to do: beta: switch its folder to main. Then start the runner again to build beta.');
  }, 90_000);

  it('BL-64: the middle repo has changes not committed: the first and third are built, its batches are skipped with its files', async () => {
    const a = makeRepo('alpha', three());
    const b = makeRepo('beta', backlogOf(item('BE-1', 'A'), item('BE-2', 'B')));
    const c = makeRepo('gamma', backlogOf(item('GA-1', 'A')));
    writeFileSync(join(b, 'scratch.txt'), 'x');
    writeFileSync(join(b, 'FEATURE_BACKLOG.md'), `${readFileSync(join(b, 'FEATURE_BACKLOG.md'), 'utf8')}\nedited\n`);
    const { res, told, lines } = await runL([a, b, c], '- alpha Batch A: AL-1\n- beta Batch A: BE-1\n- beta Batch B: BE-2\n- gamma Batch A: GA-1\n');
    expect(told.map((t) => t.split(':')[0])).toEqual(['alpha', 'gamma']);
    expect(res.started).toBe(true);
    expect(res.entries.map((e) => [e.label, e.outcome, e.why])).toEqual([
      ['alpha · Batch A · AL-1', 'built', 'AL-1 v1.0.1'],
      ['beta · Batch A · BE-1', 'skipped', 'beta: the folder has changes that are not committed'],
      ['beta · Batch B · BE-2', 'skipped', 'beta: the folder has changes that are not committed'],
      ['gamma · Batch A · GA-1', 'built', 'GA-1 v1.0.1'],
    ]);
    expect(lines).toContain('Skipped, the other repos go on (the runner looks at it again at the end): beta: The folder has changes that are not committed. Commit or remove them and start again.');
    expect(lines).toContain('   M FEATURE_BACKLOG.md'); // the window: two spaces, then git's own line
    expect(lines).toContain('  ?? scratch.txt');
    expect(lines.some((l) => /not reached/.test(l))).toBe(false);
    expect(runListSummary(res)).toBe(
      [
        'Run list',
        '  1. alpha · Batch A · AL-1: built (AL-1 v1.0.1)',
        '  2. beta · Batch A · BE-1: skipped: beta: the folder has changes that are not committed',
        '        M FEATURE_BACKLOG.md',
        '       ?? scratch.txt',
        '  3. beta · Batch B · BE-2: skipped: beta: the folder has changes that are not committed',
        '        M FEATURE_BACKLOG.md',
        '       ?? scratch.txt',
        '  4. gamma · Batch A · GA-1: built (GA-1 v1.0.1)',
        'What to do: beta: commit or remove the changed files listed above. Then start the runner again to build beta.',
      ].join('\n'),
    );
    expect(readFileSync(join(b, 'scratch.txt'), 'utf8')).toBe('x'); // never committed, stashed or deleted
    expect(git(b, 'status', '--porcelain')).toContain('scratch.txt');
  }, 120_000);

  it('BL-64: more than 15 changed files: 15 are shown, then the count; every repo dirty → "Nothing started"', async () => {
    const a = makeRepo('alpha', three());
    const b = makeRepo('beta', backlogOf(item('BE-1', 'A')));
    for (let i = 1; i <= 18; i++) writeFileSync(join(a, `f${String(i).padStart(2, '0')}.txt`), 'x');
    writeFileSync(join(b, 'one.txt'), 'x');
    const { res, prompts, lines } = await runL([a, b], '- alpha Batch A: AL-1\n- beta Batch A: BE-1\n- backlogkit Batch A: BL-1\n');
    expect(prompts).toHaveLength(0);
    expect(res.started).toBe(false);
    expect(lines).toContain('Nothing started: alpha: The folder has changes that are not committed. Commit or remove them and start again.');
    expect(lines).toContain('Nothing started: beta: The folder has changes that are not committed. Commit or remove them and start again.');
    expect(lines).toContain('  ?? f15.txt');
    expect(lines).not.toContain('  ?? f16.txt');
    expect(lines).toContain('  and 3 more');
    const sum = runListSummary(res).split('\n');
    expect(sum[0]).toBe('Run list: Nothing started.');
    expect(sum.filter((l) => l.startsWith('       ?? f'))).toHaveLength(15);
    expect(sum).toContain('       and 3 more');
    expect(sum.at(-1)).toBe('What to do: alpha: commit or remove the changed files listed above. beta: commit or remove the changed files listed above. Then start the runner again to build them.');
    expect(fileList(Array.from({ length: 15 }, (_, i) => `?? ${i}`))).toHaveLength(15);
  }, 90_000);

  it('a batch that does not ship stops that repo’s later entries only; other repos go on', async () => {
    const a = makeRepo('alpha', three());
    const b = makeRepo('beta', backlogOf(item('BE-1', 'A')));
    const { res, told } = await runL([a, b], '- alpha Batch A: AL-1\n- alpha Batch B: AL-2\n- beta Batch A: BE-1\n', { STUB_SKIP: 'AL-1' });
    expect(told).toHaveLength(2);
    expect(res.entries.map((e) => [e.label, e.outcome, e.why])).toEqual([
      ['alpha · Batch A · AL-1', 'stopped', 'Stopped: AL-1 was not in BUILT.md after the session; it said: Backlog is empty. I built nothing.'],
      ['alpha · Batch B · AL-2', 'not reached', 'alpha stopped at alpha · Batch A · AL-1.'],
      ['beta · Batch A · BE-1', 'built', 'BE-1 v1.0.1'],
    ]);
  }, 90_000);

  it('BL-62: saves the run status at four moments only: start, a batch starts, a batch ends, the end; never a path', async () => {
    const a = makeRepo('alpha', three(), '# Built\n\n## 2026-12-14\n- AL-9 — Old thing (v0.9.0)\n');
    const b = makeRepo('beta', backlogOf(item('BE-1', 'A')));
    process.env.STUB_MODE = 'ship';
    process.env.STUB_SKIP = 'BE-1';
    const texts: string[] = [];
    const config: RunnerConfig = { repos: [a, b].map((folder) => ({ folder })), claude: [process.execPath, STUB], sessionTimeoutMinutes: 45 };
    try {
      await runList({ config, runClaude: claudeRunner(config, () => {}), log: () => {}, list: parseRunList('- alpha Batch Z: AL-9\n- alpha Batch A: AL-1\n- beta Batch A: BE-1\n- beta Batch B: BE-2\n'), status: (t) => texts.push(t) });
    } finally {
      delete process.env.STUB_SKIP;
    }
    const seen = texts.map((t) => parseRunnerStatus(t)!);
    const states = seen.map((st) => `${st.state}: ${st.lines.map((l) => l.state).join(', ')}`);
    expect(states).toEqual([
      'running: waiting, waiting, waiting, waiting', // the run starts
      'running: skipped, waiting, waiting, waiting', // a batch ends (skipped: already built)
      'running: skipped, building, waiting, waiting', // a batch's session starts
      'running: skipped, built, waiting, waiting', // it ends: built
      'running: skipped, built, building, waiting',
      'running: skipped, built, stopped, waiting', // stopped: its last line
      'ended: skipped, built, stopped, not reached', // the run ends ("not reached" is saved with it)
    ]);
    const last = seen.at(-1)!;
    expect(last.lines.map((l) => l.detail)).toEqual(['already built (v0.9.0).', '1.0.2', 'Backlog is empty. I built nothing.', 'beta stopped at beta · Batch A · BE-1.']);
    expect(last.timeoutMinutes).toBe(45);
    expect(last.endedAt).not.toBeNull();
    expect(seen[2]!.lines[1]!.detail).toMatch(/^\d{4}-\d\d-\d\dT/); // building since
    for (const t of texts) {
      expect(t).not.toContain(root);
      expect(t).not.toContain(tmpdir());
      expect(t).not.toMatch(/[A-Za-z]:\\|\/Users\/|\/tmp\//);
    }
  }, 90_000);

  it('BL-67: a batch stopped after its session: its status line says which IDs are in BUILT.md and which are not', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A'), item('AL-2', 'A'), item('AL-3', 'B')));
    process.env.STUB_MODE = 'ship';
    process.env.STUB_SKIP = 'AL-2';
    const texts: string[] = [];
    const config: RunnerConfig = { repos: [{ folder: a }], claude: [process.execPath, STUB] };
    try {
      await runList({ config, runClaude: claudeRunner(config, () => {}), log: () => {}, list: parseRunList('- alpha Batch A: AL-1, AL-2\n- alpha Batch B: AL-3\n'), status: (t) => texts.push(t) });
    } finally {
      delete process.env.STUB_SKIP;
    }
    expect(texts.at(-1)).toMatch(/^- alpha Batch A: AL-1, AL-2 \(guess none, took \d+ min\) \[not built: AL-1, AL-2\] → stopped: /m);
    const last = parseRunnerStatus(texts.at(-1)!)!;
    expect(last.lines[0]).toMatchObject({ state: 'stopped', notBuilt: ['AL-1', 'AL-2'], builtIds: [] });
    expect(last.lines[1]).toMatchObject({ state: 'not reached' });
    expect(last.lines[1]!.notBuilt).toBeUndefined();
  }, 90_000);

  it('BL-83: a batch is built with the items it has on main when it starts: one added after the pick is named and built, one taken out is not named; the status line says so only when they differ', async () => {
    const est = '**Estimate:** build ~10 min · suite ~5 min\n';
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'Q', est), item('AL-3', 'R', est), item('AL-4', 'S', est)));
    process.env.STUB_MODE = 'ship';
    const texts: string[] = [];
    const lines: string[] = [];
    const told: string[] = [];
    const config: RunnerConfig = { repos: [{ folder: a }], claude: [process.execPath, STUB] };
    const real = claudeRunner(config, () => {});
    const list = parseRunList('- alpha Batch S: AL-4\n- alpha Batch Q: AL-1\n- alpha Batch R: AL-3, AL-9\n');
    const res = await runList({
      config,
      log: (l) => lines.push(l),
      list,
      status: (t) => texts.push(t),
      runClaude: async (folder, prompt, ms, step, stop) => {
        told.push(prompt);
        if (told.length === 1) {
          // while the first batch builds, Claude chat adds AL-2 to Batch Q
          const other = join(root, 'alpha-chat');
          git(root, 'clone', '-q', join(root, 'alpha-origin.git'), other);
          const f = join(other, 'FEATURE_BACKLOG.md');
          writeFileSync(f, readFileSync(f, 'utf8').replace(/\r\n/g, '\n').replace('### AL-3', `${item('AL-2', 'Q', est)}### AL-3`));
          git(other, 'commit', '-qam', 'AL-2');
          git(other, 'push', '-q', 'origin', 'main');
          git(folder, 'pull', '-q', '--ff-only', 'origin', 'main');
        }
        return real(folder, prompt, ms, step, stop);
      },
    });
    expect(told[1]).toContain('Batch Q: AL-1, AL-2.');
    expect(told[2]).not.toContain('AL-9');
    expect(res.entries.map((e) => e.outcome)).toEqual(['built', 'built', 'built']);
    const built = git(root, '--git-dir', join(root, 'alpha-origin.git'), 'show', 'main:BUILT.md');
    for (const id of ['AL-1', 'AL-2', 'AL-3', 'AL-4']) expect(built).toContain(`- ${id} — `);
    const end = texts.at(-1)!;
    expect(end).toMatch(/^- alpha Batch S: AL-4 \(guess 15 min, took \d+ min\) → built: /m);
    expect(end).toMatch(/^- alpha Batch Q: AL-1 \(guess 25 min, took \d+ min\) \[items now: AL-1, AL-2 · picked as: AL-1\] → built: /m);
    expect(end).toMatch(/^- alpha Batch R: AL-3, AL-9 \(guess 15 min, took \d+ min\) \[items now: AL-3 · picked as: AL-3, AL-9\] → built: /m);
    expect(lines).toContain('alpha · Batch Q · AL-1: its items now are AL-1, AL-2 (it was picked as AL-1). It is built as it is now.');
    const read = parseRunnerStatus(end)!;
    expect(read.lines.map((l) => l.nowIds)).toEqual([undefined, ['AL-1', 'AL-2'], ['AL-3']]);
    expect(changedNotes(read.lines[1]!)).toEqual(['AL-2 was added to this batch after you picked it.']);
    expect(changedNotes(read.lines[2]!)[0]).toMatch(/^AL-9 was in this batch when you picked it, but not when the runner started it/);
    expect(changedNotes(read.lines[0]!)).toEqual([]);
    expect(runnerStatusText(read)).toBe(end);
  }, 120_000);

  it('BL-83: a batch with nothing left to build (moved away, or stuck) is skipped with the reason, and the repo’s next batch starts', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'B'), item('AL-2', 'C', 'Blocked: waits for alpha AL-3\n'), item('AL-3', 'D')));
    const { res, told } = await runL([a], '- alpha Batch A: AL-1\n- alpha Batch C: AL-2\n- alpha Batch B: AL-1\n');
    expect(told).toHaveLength(1);
    expect(res.entries.map((e) => [e.outcome, e.why])).toEqual([
      ['skipped', 'It is not in “Will be built next” any more.'],
      ['skipped', 'It is stuck: AL-2 waits for alpha AL-3 → run alpha Batch D first.'],
      ['built', 'AL-1 v1.0.1'],
    ]);
  }, 60_000);

  it('BL-84: the message says the named items are the whole job, blocked ones are left out on purpose, and never to end on a question', () => {
    const t = runnerText('Build Batch H. BacklogKit says Batch H is GT-143.', ['GT-143']);
    expect(t).toMatch(/^Build Batch H\. BacklogKit says Batch H is GT-143\. The build runner started this session\./);
    expect(t).toContain('The items named here are the whole job: GT-143.');
    expect(t).toContain('with a `Blocked:` line are left out on purpose: they are not a difference.');
    expect(t).toContain('Nobody will answer a question, so never end on one');
    expect(t).toContain('build the other named items, and list what you left and why at the end of your report');
    expect(t).toContain('Build nothing only when none of the named items can be built.');
    expect(t).not.toContain('tell me the difference');
  });

  it('BL-84: a blocked item, or one the session left, does not stop the batch: it is built, the line says what was left out, the repo’s next batch starts; a batch with only a blocked item is skipped and the next repo goes on', async () => {
    const est = '**Estimate:** build ~10 min · suite ~5 min\n';
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'H', est), item('AL-2', 'H', 'Blocked: waits for beta BE-9\n'), item('AL-3', 'I', est), item('AL-4', 'I', est), item('AL-5', 'J', est), item('AL-6', 'K', 'Blocked: which colour do you want?\n')));
    const b = makeRepo('beta', backlogOf(item('BE-1', 'A', est)));
    process.env.STUB_MODE = 'ship';
    process.env.STUB_LEAVE = 'AL-4';
    const texts: string[] = [];
    const config: RunnerConfig = { repos: [a, b].map((folder) => ({ folder })), claude: [process.execPath, STUB] };
    let res: Awaited<ReturnType<typeof runList>>;
    try {
      res = await runList({ config, runClaude: claudeRunner(config, () => {}), log: () => {}, list: parseRunList('- alpha Batch H: AL-1\n- alpha Batch I: AL-3, AL-4\n- alpha Batch K: AL-6\n- alpha Batch J: AL-5\n- beta Batch A: BE-1\n'), status: (t) => texts.push(t) });
    } finally {
      delete process.env.STUB_LEAVE;
    }
    expect(res.entries.map((e) => [e.outcome, e.why])).toEqual([
      ['built', 'AL-1 v1.0.1; left out: AL-2, blocked'],
      ['built', 'AL-3 v1.0.2; left out: AL-4, not built'],
      ['skipped', 'It is stuck: AL-6 needs your answer.'],
      ['built', 'AL-5 v1.0.3'],
      ['built', 'BE-1 v1.0.1'],
    ]);
    expect(runListSummary(res)).toContain('1. alpha · Batch H · AL-1: built (AL-1 v1.0.1; left out: AL-2, blocked)');
    const end = texts.at(-1)!;
    expect(end).toMatch(/^- alpha Batch H: AL-1 \(guess 15 min, took \d+ min\) \[left out: AL-2, blocked\] → built: 1\.0\.1$/m);
    const read = parseRunnerStatus(end)!;
    expect(read.lines.map((l) => l.leftOut)).toEqual([[{ id: 'AL-2', why: 'blocked' }], [{ id: 'AL-4', why: 'not built' }], undefined, undefined, undefined]);
    expect(lineNotes(read.lines[0]!)).toEqual(["AL-2 was left out: it is stuck, so it can't be built yet."]);
    expect(lineNotes(read.lines[1]!)).toEqual(['AL-4 was left out: the session did not build it. It is still in the plan.']);
    expect(runnerStatusText(read)).toBe(end);
  }, 120_000);

  it('BL-84: --all: what a session left out is never tried again in that run', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A'), item('AL-2', 'A')));
    process.env.STUB_LEAVE = 'AL-2';
    try {
      const { sums, prompts } = await run([a], 'ship');
      expect(prompts).toHaveLength(1);
      expect(sums[0]!.built[0]!.items.map((i) => i.id)).toEqual(['AL-1']);
      expect(sums[0]!.stopped).toBe('Stopped: AL-2 was left out by the session that built the rest of the batch.');
    } finally {
      delete process.env.STUB_LEAVE;
    }
  }, 60_000);

  it('BL-63: every line carries its guess (read when the run starts) and, once finished, the minutes it took', async () => {
    const est = (b: string, s: string) => `**Estimate:** build ${b} · suite ${s}\n`;
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A', est('~10–20 min', '~5 min')), item('AL-2', 'A', est('~8 min', '~3 min')), item('AL-3', 'B')), '# Built\n\n## 2026-12-14\n- AL-9 — Old thing (v0.9.0)\n');
    const b = makeRepo('beta', backlogOf(item('BE-1', 'A', est('~30 min', '~5 min')), item('BE-2', 'B', est('~6 min', '~2 min'))));
    process.env.STUB_MODE = 'ship';
    process.env.STUB_SKIP = 'BE-1';
    const texts: string[] = [];
    const config: RunnerConfig = { repos: [a, b].map((folder) => ({ folder })), claude: [process.execPath, STUB] };
    try {
      await runList({ config, runClaude: claudeRunner(config, () => {}), log: () => {}, list: parseRunList('- alpha AL-9\n- alpha Batch A: AL-1, AL-2\n- alpha Batch B: AL-3\n- beta Batch A: BE-1\n- beta Batch B: BE-2\n'), status: (t) => texts.push(t) });
    } finally {
      delete process.env.STUB_SKIP;
    }
    const first = parseRunnerStatus(texts[0]!)!;
    // AL-1 + AL-2: 15 + 8 build, suite 5 once = 28; AL-3 has no estimate; AL-9 is not in the plan (built already)
    expect(first.lines.map((l) => l.guess)).toEqual([null, 28, null, 35, 8]);
    expect(first.lines.map((l) => l.took)).toEqual([null, null, null, null, null]);
    expect(texts[0]).toContain('- alpha Batch A: AL-1, AL-2 (guess 28 min) → waiting\n');
    expect(texts[0]).toContain('- alpha AL-9 (guess none) → waiting\n');
    const last = parseRunnerStatus(texts.at(-1)!)!;
    expect(last.lines.map((l) => l.state)).toEqual(['skipped', 'built', 'built', 'stopped', 'not reached']);
    expect(last.lines.map((l) => l.guess)).toEqual([null, 28, null, 35, 8]); // the guesses stay as read at the start
    // a test session takes seconds: 0 whole minutes, but written for built, stopped and skipped; not reached has none
    expect(last.lines.map((l) => l.took)).toEqual([0, 0, 0, 0, null]);
    expect(texts.at(-1)).toMatch(/^- alpha Batch A: AL-1, AL-2 \(guess 28 min, took 0 min\) → built: \d+\.\d+\.\d+$/m);
  }, 90_000);

  it('BL-62: a reason is written without folder paths; a stopped batch shows the session’s last line', () => {
    expect(scrub('Error: C:\\Users\\alexc\\footykit\\src\\a.ts failed')).toBe('Error: (a path) failed');
    expect(scrub('see /home/me/x/y.ts and ~/repo/z.md, \\\\server\\share\\f')).toBe('see (a path) and (a path) (a path)');
    expect(scrub('3/4 done (v1.2.0) a/b')).toBe('3/4 done (v1.2.0) a/b');
    expect(scrub('x'.repeat(500))).toHaveLength(200);
    expect(lastLine('Stopped: AL-1 was not in BUILT.md after the session; it said: Line one.\nThe last line.')).toBe('The last line.');
    expect(lastLine('Stopped: the session ran longer than 45 min, so it was stopped.')).toBe('Stopped: the session ran longer than 45 min, so it was stopped.');
  });

  it('the usage limit stops everything after it', async () => {
    const a = makeRepo('alpha', three());
    const b = makeRepo('beta', backlogOf(item('BE-1', 'A')));
    process.env.STUB_MODE = 'limit';
    const lines: string[] = [];
    const config: RunnerConfig = { repos: [a, b].map((folder) => ({ folder })), claude: [process.execPath, STUB] };
    const res = await runList({ config, runClaude: claudeRunner(config, () => {}), log: (l) => lines.push(l), list: parseRunList('- alpha Batch A: AL-1\n- beta Batch A: BE-1\n') });
    expect(res.entries.map((e) => e.outcome)).toEqual(['stopped', 'not reached']);
    expect(res.entries[1]!.why).toBe('Claude Code hit the usage limit.');
  }, 60_000);

  it('an empty or missing list ends at once', async () => {
    const a = makeRepo('alpha', three());
    for (const text of ['', '# Run list\n\nNothing picked.\n']) {
      const { res, lines, prompts } = await runL([a], text);
      expect(prompts).toHaveLength(0);
      expect(res.entries).toEqual([]);
      expect(lines).toEqual([RUN_LIST_EMPTY]);
    }
    expect(RUN_LIST_EMPTY).toBe('The run list is empty. Pick batches in BacklogKit.');
  }, 60_000);

  it('an entry for backlogkit (the repo the runner runs from) is refused; the rest is built', async () => {
    const a = makeRepo('alpha', three());
    const self = makeRepo('backlogkit', backlogOf(item('BL-1', 'A')));
    const { res, told } = await runL([a, self], '- backlogkit Batch A: BL-1\n- alpha Batch A: AL-1\n');
    expect(told).toEqual([expect.stringMatching(/^alpha: Build the backlog\./)]);
    expect(res.entries[0]).toEqual({ label: 'backlogkit · Batch A · BL-1', outcome: 'skipped', why: SELF_REFUSAL });
    expect(SELF_REFUSAL).toBe("Build backlogkit's own batches in a normal Claude Code chat: the runner can't rebuild itself while it runs.");
    // --all refuses it too
    const all = await run([self], 'ship');
    expect(all.prompts).toHaveLength(1); // only the one above
    expect(all.sums[0]!.stopped).toBe(`Skipped: ${SELF_REFUSAL}`);
  }, 90_000);

  it('--dry-run shows every entry and what would happen to it; starts nothing', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A'), item('AL-2', 'B', 'Blocked: which colour?\n')), '# Built\n\n## 2026-12-14\n- AL-9 — Old (v0.9.0)\n');
    const lines: string[] = [];
    dryRunList({ repos: [{ folder: a }] }, parseRunList('- alpha Batch A: AL-1\n- alpha Batch B: AL-2\n- alpha Batch Z: AL-9\n- backlogkit Batch A: BL-1\n- gamma GA-1\n'), (l) => lines.push(l));
    expect(lines).toEqual([
      'A real run would skip it: gamma has no folder in build-runner.config.json. Add it, like { "folder": "C:\\\\Users\\\\you\\\\gamma" }.',
      `1. alpha · Batch A · AL-1: would be built (AL-1). It would be told: ${runnerText('Build the backlog. BacklogKit says the top batch is Batch A: AL-1.', ['AL-1'])}`,
      '2. alpha · Batch B · AL-2: skipped: It is stuck: AL-2 needs your answer.',
      '3. alpha · Batch Z · AL-9: skipped: already built (v0.9.0).',
      `4. backlogkit · Batch A · BL-1: refused: ${SELF_REFUSAL}`,
      "5. gamma · GA-1: would be skipped: gamma: no folder in the runner's config",
    ]);
    expect(existsSync(stubLog)).toBe(false);
  }, 60_000);

  it('--all follows the order "Will be built next" shows (newest changed plan first), not the config’s order', async () => {
    process.env.GIT_COMMITTER_DATE = '2026-12-01T10:00:00Z';
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    process.env.GIT_COMMITTER_DATE = '2026-12-10T10:00:00Z';
    const b = makeRepo('beta', backlogOf(item('BE-1', 'A')));
    delete process.env.GIT_COMMITTER_DATE;
    const { prompts, lines, sums } = await run([a, b], 'ship');
    expect(prompts.map((p) => resolve(p.cwd))).toEqual([resolve(b), resolve(a)]);
    expect(lines[0]).toBe('Order (as "Will be built next" shows it): beta → alpha');
    expect(sums.map((s) => s.repo)).toEqual(['beta', 'alpha']);
  }, 60_000);

  it('the command reads RUN_LIST.md from the state branch (fetched), and an empty one ends at once', () => {
    const kit = makeRepo('kit', backlogOf());
    const a = makeRepo('alpha', three());
    const file = join(root, 'config.json');
    writeFileSync(file, JSON.stringify({ repos: [{ folder: a }], claude: [process.execPath, STUB] }));
    const cmd = (...flags: string[]) => execFileSync(process.execPath, [resolve('node_modules/tsx/dist/cli.mjs'), resolve('scripts/build-runner.ts'), file, `--run-list=${kit}`, ...flags], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, BACKLOGKIT_RUN_LOCK: join(root, 'run.lock') } });
    expect(cmd()).toContain('The run list is empty. Pick batches in BacklogKit.');
    // pushed from another clone: the runner must fetch, not trust its checkout
    pushState({ 'RUN_LIST.md': '# Run list\n\n- alpha Batch B: AL-2\n' });
    const out = cmd('--dry-run');
    expect(out).toContain('1. alpha · Batch B · AL-2: would be built (AL-2). It would be told: Build Batch B.');
    expect(existsSync(stubLog)).toBe(false);
  }, 90_000);
});

// BL-58: the runner's check of the PC, saved to this repo's state branch (BL-71) as RUNNER_CHECK.md (throwaway repos, stand-in claude).
describe('build runner: the PC check (BL-58)', () => {
  const tsx = resolve('node_modules/tsx/dist/cli.mjs');
  const cmdIn = (file: string, kit: string, ...flags: string[]) =>
    execFileSync(process.execPath, [tsx, resolve('scripts/build-runner.ts'), file, `--run-list=${kit}`, ...flags], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, BACKLOGKIT_RUN_LOCK: join(root, 'run.lock') } });
  const saved = (name: string) => git(root, '--git-dir', join(root, `${name}-origin.git`), 'show', 'runner-state:RUNNER_CHECK.md');
  const pushList = (text: string) => pushState({ 'RUN_LIST.md': text });
  const commitsOn = (branch: string) => git(root, '--git-dir', join(root, 'kit-origin.git'), 'rev-list', '--count', branch);

  it('one line per repo: ready, no folder in the config, folder missing, not on main, changes not committed; never a path', () => {
    const ready = makeRepo('ready', backlogOf(item('RE-1', 'A')));
    const branch = makeRepo('branchy', backlogOf(item('BR-1', 'A')));
    git(branch, 'checkout', '-q', '-b', 'side');
    const dirty = makeRepo('dirty', backlogOf(item('DI-1', 'A')));
    writeFileSync(join(dirty, 'new.txt'), 'x');
    const config: RunnerConfig = { repos: [{ folder: ready }, { folder: branch }, { folder: dirty }, { folder: join(root, 'gone') }], model: 'claude-opus-5-5', effort: 'medium' };
    const list = parseRunList('- ready Batch A: RE-1\n- selfchat Batch D: SC-44\n- backlogkit Batch A: BL-1\n').entries;
    const check = pcCheck(config, list, checkModelPart(config, true), root, new Date('2026-12-15T21:40:00Z'), false);
    const text = runnerCheckText(check);
    expect(text).toContain('Checked: 2026-12-15T21:40:00.000Z\nModel: Opus 5.5, Medium (accepted by Claude Code)\nOn the run list: ready, selfchat\nStart button: not set up\n\n- ready: ready\n- branchy: not ready: the folder is not on main\n- dirty: not ready: the folder has changes that are not committed\n  changed: ?? new.txt\n- gone: not ready: the folder does not exist\n- selfchat: not ready: no folder in the runner\'s config\n');
    expect(text).not.toContain(root);
    expect(text).not.toContain(tmpdir());
    expect(text).not.toMatch(/[A-Za-z]:\\|\/Users\/|\/tmp\//);
    const back = parseRunnerCheck(text)!;
    expect(back.repos.find((r) => r.repo === 'selfchat')).toEqual({ repo: 'selfchat', state: 'no-config', reason: "no folder in the runner's config" });
    expect(back.listed).toEqual(['ready', 'selfchat']);
    expect(back.modelState).toBe('accepted');
    expect(back.repos.find((r) => r.repo === 'dirty')).toEqual({ repo: 'dirty', state: 'dirty', reason: 'the folder has changes that are not committed', files: ['?? new.txt'] }); // BL-64
    expect(checkModelPart({}, null)).toEqual({ text: "this PC's default model", state: 'default' });
    expect(checkModelPart({ model: 'opus' }, false).state).toBe('refused');
  }, 60_000);

  it('--check saves the check to the state branch without touching the folder, and starts no session', () => {
    const kit = makeRepo('kit', backlogOf());
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    pushList('# Run list\n\n- alpha Batch A: AL-1\n');
    const file = join(root, 'config.json');
    writeFileSync(file, JSON.stringify({ repos: [{ folder: a }], claude: [process.execPath, STUB] }));
    const head = git(kit, 'rev-parse', 'HEAD');
    const out = cmdIn(file, kit, '--check');
    expect(out).toContain('PC check: alpha: ready');
    expect(out).toContain('Saved the PC check to GitHub (RUNNER_CHECK.md).');
    expect(out).toContain('Check done. No session was started.');
    expect(existsSync(stubLog)).toBe(false); // no session (no model set, so not even the model check)
    expect(saved('kit')).toMatch(/On the run list: alpha\nStart button: (set up|not set up)\n\n- alpha: ready/);
    expect(git(kit, 'rev-parse', 'HEAD')).toBe(head); // the clone's folder and branch are left alone
    expect(git(kit, 'status', '--porcelain')).toBe('');
    // with a model set: only the model check runs, never a build session
    writeFileSync(file, JSON.stringify({ repos: [{ folder: a }], claude: [process.execPath, STUB], model: 'claude-opus-5-5' }));
    cmdIn(file, kit, '--check');
    const asked = readFileSync(stubLog, 'utf8').trim().split('\n').map((l) => (JSON.parse(l) as { args: string[] }).args.at(-1));
    expect(asked.every((p) => p === '--help' || p === 'Reply with the word OK.')).toBe(true);
    expect(saved('kit')).toContain('Model: Opus 5.5 (accepted by Claude Code)');
  }, 90_000);

  it('a run and a dry run save the check too; an empty list still saves it', () => {
    const kit = makeRepo('kit', backlogOf());
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    const file = join(root, 'config.json');
    writeFileSync(file, JSON.stringify({ repos: [{ folder: a }], claude: [process.execPath, STUB] }));
    expect(cmdIn(file, kit)).toContain('The run list is empty.');
    expect(saved('kit')).toMatch(/On the run list: \(empty\)\nStart button: (set up|not set up)\n\n- alpha: ready/);
    pushList('# Run list\n\n- alpha Batch A: AL-1\n');
    writeFileSync(join(a, 'wip.txt'), 'x');
    expect(cmdIn(file, kit, '--dry-run')).toContain('A real run would skip it: alpha: The folder has changes that are not committed.');
    expect(saved('kit')).toContain('- alpha: not ready: the folder has changes that are not committed');
  }, 90_000);

  it('BL-71: no state branch yet → the list reads as empty and the first save makes the branch, with deployments off; main never gets a commit', () => {
    const kit = makeRepo('kit', backlogOf());
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    const file = join(root, 'config.json');
    writeFileSync(file, JSON.stringify({ repos: [{ folder: a }], claude: [process.execPath, STUB] }));
    const out = cmdIn(file, kit);
    expect(out).toContain('The run list is empty.');
    expect(out).toContain('Saved the PC check to GitHub (RUNNER_CHECK.md).');
    const bare = join(root, 'kit-origin.git');
    expect(git(root, '--git-dir', bare, 'ls-tree', '--name-only', 'runner-state').split('\n')).toEqual(['RUNNER_CHECK.md', 'vercel.json']);
    const off = { 'runner-state': false };
    expect(JSON.parse(git(root, '--git-dir', bare, 'show', 'runner-state:vercel.json')).git.deploymentEnabled).toEqual(off);
    expect(JSON.parse(readFileSync('vercel.json', 'utf8')).git.deploymentEnabled).toMatchObject(off); // the same setting on main
    // a whole run: every save lands on the state branch
    pushList('# Run list\n\n- alpha Batch A: AL-1\n');
    process.env.STUB_MODE = 'ship';
    expect(cmdIn(file, kit)).toContain('1. alpha · Batch A · AL-1: built');
    expect(Number(commitsOn('runner-state'))).toBeGreaterThan(4);
    expect(commitsOn('main')).toBe('1');
    // the branch is deleted on GitHub: the old copy in the clone is not read
    git(root, '--git-dir', bare, 'update-ref', '-d', 'refs/heads/runner-state');
    expect(readRunList(kit)).toEqual({ entries: [], bad: [] });
  }, 90_000);

  it('BL-62: a run saves RUNNER_STATUS.md to the state branch, ended, with each line; the clone is left alone', () => {
    const kit = makeRepo('kit', backlogOf());
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    pushList('# Run list\n\n- alpha Batch A: AL-1\n');
    const file = join(root, 'config.json');
    writeFileSync(file, JSON.stringify({ repos: [{ folder: a }], claude: [process.execPath, STUB] }));
    process.env.STUB_MODE = 'ship';
    const head = git(kit, 'rev-parse', 'HEAD');
    const out = cmdIn(file, kit);
    expect(out).toContain('Saved the run status to GitHub (RUNNER_STATUS.md).');
    const status = git(root, '--git-dir', join(root, 'kit-origin.git'), 'show', 'runner-state:RUNNER_STATUS.md');
    expect(status).toContain('Run: ended\n');
    expect(status).toMatch(/^- alpha Batch A: AL-1 \(guess none, took 0 min\) → built: 1.0.1$/m); // BL-63: no estimate in this plan
    expect(status).not.toContain(root);
    expect(git(kit, 'rev-parse', 'HEAD')).toBe(head);
    expect(git(kit, 'status', '--porcelain')).toBe('');
  }, 90_000);

  it('a failed push is one line, and the run goes on and builds', () => {
    const kit = makeRepo('kit', backlogOf());
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    pushList('# Run list\n\n- alpha Batch A: AL-1\n');
    // GitHub refuses the push (a hook in the "GitHub" repo), but fetching still works
    const hook = join(root, 'kit-origin.git', 'hooks', 'pre-receive');
    writeFileSync(hook, '#!/bin/sh\necho "refused for the test" >&2\nexit 1\n', { mode: 0o755 });
    const file = join(root, 'config.json');
    writeFileSync(file, JSON.stringify({ repos: [{ folder: a }], claude: [process.execPath, STUB] }));
    process.env.STUB_MODE = 'ship';
    const out = cmdIn(file, kit);
    expect(out).toMatch(/Could not save the PC check to GitHub \(RUNNER_CHECK\.md\): .* The run goes on\./);
    // BL-62: every run status save fails too, and the run still builds
    expect(out).toMatch(/Could not save the run status to GitHub \(RUNNER_STATUS\.md\): .* The run goes on\./);
    expect(out).toContain('1. alpha · Batch A · AL-1: built');
    expect(() => saved('kit')).toThrow();
  }, 90_000);
});

// BL-59: the Start button's link type (under a test-only name, never the real one) and one run at a time.
describe('build runner: the Start button and one run at a time (BL-59)', () => {
  const windows = process.platform === 'win32';
  it.runIf(windows)('setup registers the link type; it runs this repo\'s .cmd with nothing from the link; remove takes it out', () => {
    const scheme = `backlogkit-runner-test-${process.pid}`;
    expect(scheme).not.toBe(BUTTON_SCHEME);
    try {
      expect(installButton(scheme)).toMatch(/^Done: the Start button is set up on this PC\./);
      const cmd = buttonRegistered(scheme)!;
      expect(cmd).toBe(buttonCommand());
      expect(cmd).toContain(`""${runnerCmd()}""`);
      expect(runnerCmd()).toBe(resolve('scripts', 'build-runner.cmd'));
      expect(cmd).not.toMatch(/%\d|%\*|%L/i); // nothing from the link is passed on
      expect(buttonSetUp(scheme)).toBe(true);
      expect(buttonSetUp(scheme, join(root, 'other.cmd'))).toBe(false); // another folder's runner is not this one
      expect(execFileSync('reg', ['query', `HKCU\\Software\\Classes\\${scheme}`, '/v', 'URL Protocol'], { encoding: 'utf8' })).toContain('URL Protocol');
    } finally {
      expect(removeButton(scheme)).toMatch(/^Done: the Start button is removed/);
    }
    expect(buttonRegistered(scheme)).toBeNull();
    expect(buttonSetUp(scheme)).toBe(false);
    expect(removeButton(scheme)).toBe('The Start button was not set up on this PC. Nothing changed.');
  });

  it('the check file says set up / not set up', () => {
    const config: RunnerConfig = { repos: [{ folder: join(root, 'gone') }] };
    const text = (b: boolean) => runnerCheckText(pcCheck(config, [], checkModelPart(config, null), root, new Date(), b));
    expect(text(true)).toContain('Start button: set up\n');
    expect(parseRunnerCheck(text(true))!.button).toBe(true);
    expect(text(false)).toContain('Start button: not set up\n');
    expect(parseRunnerCheck(text(false))!.button).toBe(false);
  });

  it('a lock held by a running process: busy; a lock left by a dead process is ignored', () => {
    const file = join(root, 'run.lock');
    const first = runLock(file);
    expect('release' in first).toBe(true);
    writeFileSync(file, String(process.ppid)); // a process that is running
    expect(runLock(file)).toEqual({ busy: process.ppid });
    const dead = execFileSync(process.execPath, ['-e', 'console.log(process.pid)'], { encoding: 'utf8' }).trim();
    writeFileSync(file, dead);
    const again = runLock(file);
    expect('release' in again).toBe(true);
    expect(readLock(readFileSync(file, 'utf8'))).toMatchObject({ pid: process.pid }); // BL-65: with the boot time
    expect(readLock(readFileSync(file, 'utf8'))!.boot).not.toBeNull();
    if ('release' in again) again.release();
    expect(existsSync(file)).toBe(false);
  });

  it('a start while a run is going starts no session; a lock from a crashed run does not stop it', () => {
    const kit = makeRepo('kit', backlogOf());
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    pushState({ 'RUN_LIST.md': '# Run list\n\n- alpha Batch A: AL-1\n' });
    const file = join(root, 'config.json');
    writeFileSync(file, JSON.stringify({ repos: [{ folder: a }], claude: [process.execPath, STUB] }));
    const lockFile = join(root, 'run.lock');
    const cmd = () => execFileSync(process.execPath, [resolve('node_modules/tsx/dist/cli.mjs'), resolve('scripts/build-runner.ts'), file, `--run-list=${kit}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, STUB_MODE: 'ship', BACKLOGKIT_RUN_LOCK: lockFile } });
    writeFileSync(lockFile, String(process.ppid)); // "a run is going"
    expect(cmd()).toContain('A run is already going. Nothing was started.');
    expect(existsSync(stubLog)).toBe(false);
    const dead = execFileSync(process.execPath, ['-e', 'console.log(process.pid)'], { encoding: 'utf8' }).trim();
    writeFileSync(lockFile, dead); // a crashed run's lock
    expect(cmd()).toContain('1. alpha · Batch A · AL-1: built');
    expect(existsSync(lockFile)).toBe(false); // let go when the run ends
  }, 90_000);
});

describe('build runner: standing in line for the full check (BL-78)', () => {
  const MIN = 60_000;
  const mins = (ms: number) => Math.floor(ms / MIN);
  /**
   * One session on a fake clock: each step is [minutes, who has the full check while it stands in line], or [minutes] of
   * building. It ends when its steps are done (shipping when `ship`), or when the runner stops it.
   */
  const session = async (steps: [number, string?][], over: Partial<RunnerConfig> = {}) => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A', '**Estimate:** build ~20 min · suite ~8 min\n')));
    const lock = join(root, 'home', 'full-check.lock');
    const queue = join(root, 'home', 'full-check-queue');
    mkdirSync(queue, { recursive: true });
    const lines: string[] = [];
    const texts: { text: string; at: number }[] = [];
    const titles: string[] = [];
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const from = Date.now();
    let stoppedAt: number | null = null;
    try {
      const running = runList({
        config: { repos: [{ folder: a }], ...over },
        log: (l) => lines.push(l),
        list: parseRunList('- alpha Batch A: AL-1\n'),
        status: (text) => texts.push({ text, at: Math.round((Date.now() - from) / MIN) }),
        title: (x) => titles.push(x),
        fullCheckLock: lock,
        runClaude: (_folder, _prompt, _ms, _step, stop) =>
          new Promise((done) => {
            // every fake half minute: this session's ticket and the lock, as full-check.mjs would have them (the boot time
            // is written again because the PC's uptime does not move with the fake clock)
            let since: number | null = null;
            const at = (m: number) => {
              for (const [n, who] of steps) {
                if (m < n) return who ?? null;
                m -= n;
              }
              return undefined;
            };
            const put = () => {
              const who = at((Date.now() - from) / MIN);
              if (who === undefined) return end(false);
              rmSync(lock, { force: true });
              rmSync(join(queue, '1.ticket'), { force: true });
              if (who === null) return void (since = null);
              since ??= Date.now();
              writeFileSync(join(queue, '1.ticket'), checkLockText('alpha').replace(/^since .*$/m, `since ${new Date(since).toISOString()}\nrunner yes`));
              if (who) writeFileSync(lock, checkLockText(who));
            };
            const t = setInterval(put, MIN / 2);
            const end = (timedOut: boolean) => {
              clearInterval(t);
              rmSync(lock, { force: true });
              rmSync(join(queue, '1.ticket'), { force: true });
              done({ code: timedOut ? null : 0, stdout: JSON.stringify({ type: 'result', result: 'Done.' }), stderr: '', timedOut });
            };
            stop!.addEventListener('abort', () => {
              stoppedAt = Math.round((Date.now() - from) / MIN);
              end(true);
            });
            put();
          }),
      });
      let ended = false;
      void running.finally(() => (ended = true));
      for (let i = 0; i < 1000 && !ended; i++) await vi.advanceTimersByTimeAsync(MIN);
      return { res: await running, lines, titles, stoppedAt, saves: texts.map((x) => ({ at: x.at, s: parseRunnerStatus(x.text)!, text: x.text })) };
    } finally {
      vi.useRealTimers();
    }
  };

  it('waits 200 min and builds 10: not stopped at 180; the wait is not in its minutes, and it is saved when the wait starts and ends', async () => {
    const { res, stoppedAt, saves, lines, titles } = await session([[9], [200, 'gauntlet'], [1]], { sessionWaitMinutes: 300 });
    expect(stoppedAt).toBeNull();
    expect(res.entries[0]!.why).toContain('AL-1 was not in BUILT.md'); // it ended by itself (this stand-in ships nothing)
    const waiting = saves.filter((x) => x.s.lines[0]!.waitingSince);
    expect(waiting[0]!.at).toBeLessThanOrEqual(10);
    expect(waiting[0]!.s.lines[0]).toMatchObject({ state: 'building', waitingFor: 'gauntlet' });
    expect(waiting[0]!.s.fullCheck?.repo).toBe('gauntlet');
    expect(waiting[0]!.text).toMatch(/^- alpha Batch A: AL-1 \(guess 28 min\) \[full check: waiting since \S+Z; gauntlet has it\] → building: \S+Z$/m);
    const back = saves.find((x) => x.at > 100 && !x.s.lines[0]!.waitingSince)!;
    expect(back.s.lines[0]).toMatchObject({ state: 'building' });
    expect(Math.abs(back.s.lines[0]!.waited! - 200)).toBeLessThanOrEqual(1);
    const last = saves.at(-1)!.s.lines[0]!;
    expect(last.state).toBe('stopped');
    expect(Math.abs(last.took! - 10)).toBeLessThanOrEqual(1);
    expect(Math.abs(last.waited! - 200)).toBeLessThanOrEqual(1);
    expect(lines.some((l) => /^alpha · Batch A \(AL-1\) is waiting for the full check: gauntlet has it, 5 min in line\. Built for 9 min\./.test(l))).toBe(true);
    expect(lines.some((l) => l.startsWith('No step from Claude'))).toBe(false); // in line, being quiet is right
    expect(titles).toContain('Runner: alpha · Batch A · waiting for the full check');
  }, 120_000);

  it('only waits: stopped at the wait limit, naming who had the check longest', async () => {
    const { res, stoppedAt, saves } = await session([[95.5, 'gauntlet'], [40, 'footykit'], [300, '']]);
    expect(Math.abs(stoppedAt! - 180)).toBeLessThanOrEqual(1);
    expect(res.entries[0]!.outcome).toBe('stopped');
    expect(res.entries[0]!.why).toMatch(/^Stopped: waited 180 min for the full check \(gauntlet had it for 9[56] of them\)\./);
    expect(saves.at(-1)!.s.lines[0]!.detail).toMatch(/^Stopped: waited 180 min for the full check/);
  }, 120_000);

  it('builds too long: still stopped at the time limit, the wait left out', async () => {
    const { res, stoppedAt } = await session([[10], [30, 'gauntlet'], [500]], { sessionTimeoutMinutes: 60 });
    expect(Math.abs(stoppedAt! - 90)).toBeLessThanOrEqual(1);
    expect(res.entries[0]!.why).toMatch(/^Stopped: the session for Batch A \(AL-1\) ran longer than 60 min, so it was stopped\. \(Its (29|30) min in line for the full check are not counted\.\)/);
  }, 120_000);

  it('only this session’s own ticket counts: not one started by hand, of another repo, or from before it began', () => {
    const home = join(root, 'home');
    const lock = join(home, 'full-check.lock');
    mkdirSync(join(home, 'full-check-queue'), { recursive: true });
    const began = Date.now() - 10 * MIN;
    const put = (repo: string, since: number, runner: string) => writeFileSync(join(home, 'full-check-queue', '1.ticket'), checkLockText(repo).replace(/^since .*$/m, `since ${new Date(since).toISOString()}\nrunner ${runner}`));
    const look = () => {
      const w = newWait();
      lookAtLine(w, 'alpha', began, began, Date.now(), lock);
      return mins(w.ms);
    };
    put('alpha', began + MIN, 'yes');
    expect(look()).toBe(9);
    put('Alpha', began + MIN, 'no');
    expect(look()).toBe(0);
    put('beta', began + MIN, 'yes');
    expect(look()).toBe(0);
    put('alpha', began - MIN, 'yes');
    expect(look()).toBe(0);
  });

  it('a stopped session takes what it started with it, and is told it was started by the runner', async () => {
    const out = join(root, 'child.txt');
    const kid = join(root, 'kid.mjs');
    writeFileSync(kid, `import { spawn } from 'node:child_process'; import { writeFileSync } from 'node:fs'
if (process.argv[2] === 'deep') setInterval(() => {}, 1000)
else { const c = spawn(process.execPath, [process.argv[1], 'deep'], { stdio: 'ignore' }); writeFileSync(process.argv[2], c.pid + ' ' + process.env.BACKLOGKIT_RUNNER); setInterval(() => {}, 1000) }`);
    const stop = new AbortController();
    const running = claudeExec({ repos: [], claude: [process.execPath, kid] })([out], root, 60_000, undefined, stop.signal);
    while (!existsSync(out) || !readFileSync(out, 'utf8')) await new Promise((r) => setTimeout(r, 50));
    const [pid, runner] = readFileSync(out, 'utf8').split(' ');
    expect(runner).toBe('1');
    stop.abort();
    expect((await running).timedOut).toBe(true);
    if (process.platform !== 'win32') return;
    let alive = true;
    for (let i = 0; i < 60 && alive; i++) {
      try {
        process.kill(Number(pid), 0);
        await new Promise((r) => setTimeout(r, 50));
      } catch {
        alive = false;
      }
    }
    expect(alive).toBe(false);
  }, 60_000);
});
