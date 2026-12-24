// BL-78: the PC's real full-check lock and line are never looked at (this suite itself runs inside a full check).
vi.hoisted(() => {
  process.env.FULL_CHECK_LOCK = `${process.env.TEMP ?? '/tmp'}/bk-runner-no-check-${process.pid}/full-check.lock`;
});
// BL-52: the build runner, against throwaway git repos (each with its own local "GitHub" bare repo) and a stub in
// place of `claude` (tests/build-runner-stub.mjs). The real claude is never run here.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseRunList } from '../lib/run-list.mjs';
import { SELF_REFUSAL } from '../src/runList';
import { RUN_LIST_EMPTY, checkModelPart, dryRunList, fileList, lastLine, pcCheck, readRunList, runList, runListSummary } from '../scripts/build-runner';
import { BUTTON_SCHEME, buttonCommand, buttonRegistered, buttonSetUp, installButton, removeButton, runLock, runnerCmd } from '../scripts/build-runner';
import { END_FILE, agoText, buildingTitle, finalResult, modelUsed, quietLine, stillBuildingLine } from '../scripts/build-runner';
import { CUT_OFF_TEXT, bootTime, findCutOff, leftOver, lockText, readLock, type CutOff } from '../scripts/build-runner';
import { lockText as checkLockText } from '../scripts/full-check.mjs';
import { lookAtLine, newWait } from '../scripts/build-runner';
import { answerBlocked } from '../lib/moves.mjs';
import { cutOffStatus, runnerStatusText, type RunnerStatus } from '../lib/runner-status.mjs';
import { parseRunnerCheck, runnerCheckText } from '../lib/runner-check.mjs';
import { leftSentence, parseRunnerStatus, scrub } from '../lib/runner-status.mjs';
import { checkModel, claudeArgs, claudeExec, claudeRunner, dryRun, modelName, modelSummary, modelText, prepare, sameModel, lastWords, readConfig, runAll, saysLimit, sessionWords, summaryText, topBatch, type RunnerConfig } from '../scripts/build-runner';

const STUB = resolve(__dirname, 'build-runner-stub.mjs');
let root: string;
let stubLog: string;

const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

/** A repo with a bare "origin" and a working folder on main holding the given lists. → the folder. */
function makeRepo(name: string, backlog: string, built = '# Built\n'): string {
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
function pushState(files: Record<string, string>, message = 'run list') {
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

const item = (id: string, batch: string | null, extra = '') => `### ${id} — Thing ${id}\n**In short:** It does ${id}.\n${batch ? `**Batch:** ${batch}\n` : ''}${extra}\nSpec.\n\n`;
const backlogOf = (...items: string[]) => `# Feature backlog\n\n## Ready\n\n${items.join('')}## Held (needs the owner's "go")\n\n### ZZ-9 — Held thing\n**In short:** Never built.\n`;

const run = async (repos: string[], mode: 'ship' | 'nothing' | 'limit', extra: Partial<RunnerConfig> = {}) => {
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

describe('build runner (BL-52)', () => {
  it('ships a batch → goes on to the next batch in a new session, then ends when nothing is left', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A'), item('AL-2', 'A'), item('AL-3', 'B')));
    const { sums, prompts } = await run([a], 'ship');
    expect(prompts.map((p) => p.args.at(-1))).toEqual([
      'Build the backlog. BacklogKit says the top batch is Batch A: AL-1, AL-2. If you read a different top batch or different items on main, build nothing and tell me the difference.',
      'Build the backlog. BacklogKit says the top batch is Batch B: AL-3. If you read a different top batch or different items on main, build nothing and tell me the difference.',
    ]);
    expect(prompts.every((p) => resolve(p.cwd) === resolve(a))).toBe(true);
    expect(sums[0]!.built).toEqual([
      { letter: 'A', items: [{ id: 'AL-1', version: '1.0.1' }, { id: 'AL-2', version: '1.0.1' }] },
      { letter: 'B', items: [{ id: 'AL-3', version: '1.0.3' }] },
    ]);
    expect(sums[0]!.stopped).toBe('Done: nothing left to build.');
    expect(readFileSync(join(a, 'FEATURE_BACKLOG.md'), 'utf8')).toContain('ZZ-9'); // Held is never built
    expect(summaryText(sums)).toBe('alpha\n  Built 2 batches: Batch A: AL-1 (v1.0.1), AL-2 (v1.0.1); Batch B: AL-3 (v1.0.3).\n  Done: nothing left to build.');
  }, 60_000);

  it('ships nothing → stops that repo with the session’s words, never retries', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A'), item('AL-2', 'B')));
    const { sums, prompts } = await run([a], 'nothing');
    expect(prompts).toHaveLength(1);
    expect(sums[0]!.built).toEqual([]);
    expect(sums[0]!.stopped).toBe('Stopped: AL-1 was not in BUILT.md after the session; it said: Backlog is empty. I built nothing.');
  }, 60_000);

  it('the usage limit → stops every repo, the next repo starts no session', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    const b = makeRepo('beta', backlogOf(item('BE-1', 'A')));
    const { sums, prompts } = await run([a, b], 'limit');
    expect(prompts).toHaveLength(1);
    expect(sums[0]!.stopped).toMatch(/usage limit is reached\. Everything stops/);
    expect(sums[1]!.stopped).toBe('Stopped: Claude Code hit the usage limit in another repo.');
  }, 60_000);

  it('nothing buildable → ends at once, no session', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A', 'Blocked: which colour do you want?\n'), item('AL-2', null, 'Blocked: waits for beta BE-7\n')));
    const { sums, prompts } = await run([a], 'ship');
    expect(prompts).toHaveLength(0);
    expect(sums[0]!.stopped).toBe('Nothing to build: no Ready item can be built now.');
  }, 60_000);

  it('a batch whose Blocked note is satisfied on main (another repo shipped it) is built', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A', 'Blocked: waits for beta BE-7\n')));
    const b = makeRepo('beta', backlogOf(), '# Built\n\n## 2026-12-14\n- BE-7 — Beta thing (v2.0.0)\n');
    const { sums, prompts } = await run([a, b], 'ship');
    expect(prompts.map((p) => p.args.at(-1))[0]).toContain('Batch A: AL-1.');
    expect(sums[0]!.built).toEqual([{ letter: 'A', items: [{ id: 'AL-1', version: '1.0.1' }] }]);
    expect(sums[1]!.stopped).toBe('Nothing to build: no Ready item can be built now.');
  }, 60_000);

  it('a folder not on main, or with changes not committed, is not built', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    git(a, 'checkout', '-q', '-b', 'side');
    const b = makeRepo('beta', backlogOf(item('BE-1', 'A')));
    writeFileSync(join(b, 'scratch.txt'), 'x');
    const { sums, prompts } = await run([a, b], 'ship');
    expect(prompts).toHaveLength(0);
    const by = (r: string) => sums.find((x) => x.repo === r)!;
    expect(by('alpha').stopped).toBe('The folder is on branch "side", not main. Switch it to main and start again.');
    expect(by('beta').stopped).toMatch(/changes that are not committed/);
  }, 60_000);

  it('never runs two sessions in the same repo: a second runner, or the folder twice, is refused', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    writeFileSync(join(a, '.git', 'backlogkit-runner.lock'), lockText(process.ppid)); // BL-65: a running process's lock
    const held = await run([a], 'ship');
    expect(held.sums[0]!.stopped).toBe('Not started: another runner is building this repo right now.');
    rmSync(join(a, '.git', 'backlogkit-runner.lock'));
    const twice = await run([a, a], 'ship', { parallel: true });
    expect(twice.prompts).toHaveLength(1);
    expect(twice.sums[1]!.stopped).toBe('Skipped: this folder is in the config twice.');
  }, 60_000);

  it('side by side (parallel) builds every repo', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    const b = makeRepo('beta', backlogOf(item('BE-1', null)));
    const { sums } = await run([a, b], 'ship', { parallel: true });
    expect(Object.fromEntries(sums.map((s) => [s.repo, s.built.map((x) => x.items.map((i) => i.id))]))).toEqual({ alpha: [['AL-1']], beta: [['BE-1']] });
  }, 60_000);
});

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

describe('build runner dry run', () => {
  it('shows the next batch, and warns about a folder a real run would stop at (not on main, changes not committed)', () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    const b = makeRepo('beta', backlogOf(item('BE-1', 'A')));
    git(b, 'checkout', '-q', '-b', 'side');
    const c = makeRepo('gamma', backlogOf(item('GA-1', null)));
    writeFileSync(join(c, 'scratch.txt'), 'x');
    const d = makeRepo('delta', backlogOf());
    const lines: string[] = [];
    dryRun({ repos: [a, b, c, d].map((folder) => ({ folder })) }, (l) => lines.push(l));
    lines.sort(); // the order is the site's (tested in "--all follows the site's order")
    expect(lines[0]).toMatch(/^alpha: next is Batch A \(AL-1\)\. It would be told: Build the backlog\./);
    expect(lines[1]).toBe('beta: next is Batch A (BE-1), but a real run would stop here: The folder is on branch "side", not main. Switch it to main and start again.');
    expect(lines[3]).toBe('gamma: next is GA-1, but a real run would stop here: The folder has changes that are not committed. Commit or remove them and start again.');
    expect(lines[2]).toBe('delta: nothing to build.');
    expect(lines).toHaveLength(4);
  }, 60_000);
});

describe('build runner pieces', () => {
  it('starts claude unattended, approving by itself, never waiting for a person', () => {
    expect(claudeArgs('Build the backlog.')).toEqual(['--print', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'auto', '--permission-prompts', 'none', 'Build the backlog.']);
  });
  it('knows the usage-limit messages', () => {
    expect(saysLimit('Claude AI usage limit reached|1734278400')).toBe(true);
    expect(saysLimit("You've hit your limit · resets 3pm")).toBe(true);
    expect(saysLimit('5-hour limit reached ∙ resets 5pm')).toBe(true);
    expect(saysLimit('Built BL-3 (v1.2.0). The limit of 10 rows is now 20.')).toBe(false);
  });
  it('reads the session’s words from claude’s JSON', () => {
    expect(sessionWords('{"type":"result","result":"Built X-1."}')).toBe('Built X-1.');
    expect(sessionWords('plain', 'warn')).toBe('plain\nwarn');
    expect(lastWords('')).toBe('(it said nothing)');
    expect(lastWords('a'.repeat(500), 10)).toBe(`…${'a'.repeat(10)}`);
  });
  it('the top batch, with the site’s copy text; no Ready section → null', () => {
    const lists = new Map([['x', { backlog: backlogOf(item('XX-1', null)), built: null, ideas: null }]]);
    expect(topBatch('x', lists)?.text).toBe('Build the backlog. BacklogKit says the next item is XX-1 (no batch). If you read a different top batch or different items on main, build nothing and tell me the difference.');
    expect(topBatch('x', new Map([['x', { backlog: '# nothing\n', built: null, ideas: null }]]))).toBeNull();
  });
  it('the config needs repo folders', () => {
    expect(() => readConfig('{}')).toThrow(/no "repos" list/);
    expect(readConfig('{"repos":[{"folder":"C:\\\\x"}]}').repos[0]!.folder).toBe('C:\\x');
  });
});

// BL-54: the model and effort every session runs on.
describe('build runner model (BL-54)', () => {
  const stub = (): RunnerConfig['claude'] => [process.execPath, STUB];
  const sessions = (log: string) => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((l) => (JSON.parse(l) as { args: string[] }).args) : []);
  const builds = (log: string) => sessions(log).filter((a) => a.at(-1)!.startsWith('Build the backlog'));
  const cli = (config: RunnerConfig, ...flags: string[]) => {
    const file = join(root, 'config.json');
    writeFileSync(file, JSON.stringify(config));
    // BL-58: a throwaway "backlogkit" to read the run list from and save the PC check to, never the real one on GitHub
    const kit = existsSync(join(root, 'kit')) ? join(root, 'kit') : makeRepo('kit', backlogOf());
    try {
      return { code: 0, out: execFileSync(process.execPath, [resolve('node_modules/tsx/dist/cli.mjs'), resolve('scripts/build-runner.ts'), file, `--run-list=${kit}`, ...flags], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, BACKLOGKIT_RUN_LOCK: join(root, 'run.lock') } }) };
    } catch (e) {
      const x = e as { status: number; stdout: string; stderr: string };
      return { code: x.status, out: `${x.stdout}${x.stderr}` };
    }
  };
  beforeEach(() => {
    for (const k of ['STUB_REPORT', 'STUB_REFUSE_MODEL', 'STUB_HELP']) delete process.env[k];
  });

  it('passes --model and --effort when the config sets them, and neither when it does not', () => {
    expect(claudeArgs('Go.', 'auto', { model: 'claude-opus-5-5', effort: 'Medium' })).toEqual(['--print', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'auto', '--permission-prompts', 'none', '--model', 'claude-opus-5-5', '--effort', 'medium', 'Go.']);
    expect(claudeArgs('Go.', 'auto', {})).not.toContain('--model');
    expect(claudeArgs('Go.', 'auto', {})).not.toContain('--effort');
  });

  it('a session started with the config’s model: start line names it, the ended line names the model it ran on', async () => {
    process.env.STUB_REPORT = 'asked';
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    const { sums, lines, prompts } = await run([a], 'ship', { model: 'claude-opus-5-5', effort: 'medium' });
    expect(prompts[0]!.args).toEqual(expect.arrayContaining(['--model', 'claude-opus-5-5', '--effort', 'medium']));
    expect(lines).toContain('alpha: round 1: starting a new session for Batch A (AL-1) on Opus 5.5, Medium');
    expect(lines.find((l) => l.includes('session ended'))).toMatch(/\(exit code 0, model used: Opus 5\.5\)\. It said:/);
    expect(lines.some((l) => l.includes('Warning:'))).toBe(false);
    expect(modelSummary(sums)).toBe('Models\n  alpha Batch A (AL-1): asked for Opus 5.5, Medium; ran on Opus 5.5.');
  }, 60_000);

  it('a session that ran on a different model gives a Warning line, in the log and the summary', async () => {
    process.env.STUB_REPORT = 'claude-sonnet-5-5';
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    const { sums, lines } = await run([a], 'ship', { model: 'claude-opus-5-5' });
    expect(lines).toContain('alpha: Warning: it was asked to run on Opus 5.5 but ran on Sonnet 5.5.');
    expect(modelSummary(sums)).toContain('ran on Sonnet 5.5. Warning: it was asked to run on Opus 5.5 but ran on Sonnet 5.5.');
  }, 60_000);

  it('output that names no model → "model used: not reported", never the setting repeated', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    const { sums, lines } = await run([a], 'ship', { model: 'claude-opus-5-5' });
    expect(lines.find((l) => l.includes('session ended'))).toMatch(/\(exit code 0, model used: not reported\)/);
    expect(modelSummary(sums)).toBe('Models\n  alpha Batch A (AL-1): asked for Opus 5.5; model used: not reported.');
  }, 60_000);

  it('no model in the config → as before, on this PC’s default model', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    const { lines, prompts } = await run([a], 'ship');
    expect(prompts[0]!.args).not.toContain('--model');
    expect(lines).toContain("alpha: round 1: starting a new session for Batch A (AL-1) on this PC's default model");
    const ok: string[] = [];
    expect(await prepare({ repos: [{ folder: a }], claude: stub() }, claudeExec({ repos: [], claude: stub() }), (l) => ok.push(l))).toBe(true);
    expect(ok).toEqual(["Sessions run on this PC's default model."]);
    expect(sessions(stubLog).filter((x) => x.includes('--help'))).toHaveLength(0); // nothing to check
  }, 60_000);

  it('checks the settings: an accepted model and effort pass; a refused model, an unknown effort or a missing flag stop', async () => {
    const check = (c: Partial<RunnerConfig>) => checkModel({ repos: [], claude: stub(), ...c }, claudeExec({ repos: [], claude: stub() }), root);
    expect(await check({ model: 'claude-opus-5-5', effort: 'medium' })).toBeNull();
    process.env.STUB_REFUSE_MODEL = 'opus-9';
    expect(await check({ model: 'opus-9' })).toMatch(/^The config's "model" is "opus-9", and Claude Code refused it: There's an issue with the selected model \(opus-9\)\..* Use a model Claude Code accepts/);
    expect(await check({ effort: 'huge' })).toBe('The config\'s "effort" is "huge", but Claude Code only accepts: low, medium, high, xhigh, max.');
    process.env.STUB_HELP = 'old';
    expect(await check({ model: 'claude-opus-5-5' })).toBe('The config sets "model", but this Claude Code has no --model setting. Take "model" out of the config, or update Claude Code.');
  }, 60_000);

  it('a refused model stops the whole run before any session starts', () => {
    process.env.STUB_REFUSE_MODEL = 'opus-9';
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    const { code, out } = cli({ repos: [{ folder: a }], claude: stub(), model: 'opus-9' }, '--all');
    expect(code).toBe(1);
    expect(out).toMatch(/Stopped before any session: The config's "model" is "opus-9", and Claude Code refused it/);
    expect(builds(stubLog)).toHaveLength(0);
    expect(readFileSync(join(a, 'FEATURE_BACKLOG.md'), 'utf8')).toContain('AL-1');
  }, 60_000);

  it('--dry-run prints the model and effort and runs the same check', () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    const good = cli({ repos: [{ folder: a }], claude: stub(), model: 'claude-opus-5-5', effort: 'medium' }, '--all', '--dry-run');
    expect(good.code).toBe(0);
    expect(good.out).toContain('Sessions run on Opus 5.5, Medium (config: model "claude-opus-5-5", effort "medium").');
    expect(good.out).toContain('Checked: Claude Code accepts these settings.');
    expect(good.out).toMatch(/alpha: next is Batch A \(AL-1\)/);
    const bad = cli({ repos: [{ folder: a }], claude: stub(), effort: 'huge' }, '--all', '--dry-run');
    expect(bad.code).toBe(1);
    expect(bad.out).toContain('Stopped before any session: The config\'s "effort" is "huge"');
    expect(bad.out).not.toContain('next is');
    expect(builds(stubLog)).toHaveLength(0);
  }, 60_000);

  it('names models in plain words and matches aliases', () => {
    expect(modelName('claude-opus-5-5')).toBe('Opus 5.5');
    expect(modelName('claude-haiku-5-5-20261001')).toBe('Haiku 5.5');
    expect(modelName('opus')).toBe('Opus');
    expect(modelText({ effort: 'high' })).toBe("this PC's default model, High effort");
    expect(sameModel('opus', 'claude-opus-5-5')).toBe(true);
    expect(sameModel('claude-opus-5-5', 'claude-opus-5-5[1m]')).toBe(true);
    expect(sameModel('claude-opus-5-5', 'claude-sonnet-5-5')).toBe(false);
    expect(() => readConfig('{"repos":[{"folder":"x"}],"model":""}')).toThrow(/"model" must be a word/);
  });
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
      'beta: Build Batch B. BacklogKit says Batch B is BE-2. If you read different items on main, build nothing and tell me the difference.',
      'alpha: Build the backlog. BacklogKit says the top batch is Batch A: AL-1. If you read a different top batch or different items on main, build nothing and tell me the difference.',
      'beta: Build the backlog. BacklogKit says the top batch is Batch A: BE-1. If you read a different top batch or different items on main, build nothing and tell me the difference.',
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
    expect(told).toEqual(['alpha: Build AL-4. BacklogKit says AL-4 is built alone (no batch). If you read different items on main, build nothing and tell me the difference.']);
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
    process.env.STUB_LEAVE = 'AL-2';
    const texts: string[] = [];
    const config: RunnerConfig = { repos: [{ folder: a }], claude: [process.execPath, STUB] };
    try {
      await runList({ config, runClaude: claudeRunner(config, () => {}), log: () => {}, list: parseRunList('- alpha Batch A: AL-1, AL-2\n- alpha Batch B: AL-3\n'), status: (t) => texts.push(t) });
    } finally {
      delete process.env.STUB_LEAVE;
    }
    expect(texts.at(-1)).toMatch(/^- alpha Batch A: AL-1, AL-2 \(guess none, took \d+ min\) \[not built: AL-2; built: AL-1\] → stopped: /m);
    const last = parseRunnerStatus(texts.at(-1)!)!;
    expect(last.lines[0]).toMatchObject({ state: 'stopped', notBuilt: ['AL-2'], builtIds: ['AL-1'] });
    expect(last.lines[1]).toMatchObject({ state: 'not reached' });
    expect(last.lines[1]!.notBuilt).toBeUndefined();
  }, 90_000);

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
      '1. alpha · Batch A · AL-1: would be built (AL-1). It would be told: Build the backlog. BacklogKit says the top batch is Batch A: AL-1. If you read a different top batch or different items on main, build nothing and tell me the difference.',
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

// BL-58 fix: a test that starts the runner command must point it at a throwaway clone (--run-list=…), or the PC check
// it saves is pushed to the real backlogkit on GitHub (it was, three times, on 2026-12-15).
describe('runner tests never touch the real repo', () => {
  it('every command started here reads and saves through a throwaway clone, with its own run lock', () => {
    const src = readFileSync(__filename, 'utf8');
    const starts = src.split('\n').filter((l) => /execFileSync\(process\.execPath, \[[^\]]*scripts\/build-runner\.ts/.test(l));
    expect(starts.length).toBeGreaterThan(0);
    for (const l of starts) {
      expect(l).toContain('--run-list=');
      expect(l).toContain('BACKLOGKIT_RUN_LOCK');
    }
  });
});

// ---- BL-65: after a power cut (or the window closed by hand) ----

describe('build runner: after a cut-off (BL-65)', () => {
  const lockOf = (folder: string) => join(folder, '.git', 'backlogkit-runner.lock');
  const promptsNow = () => (existsSync(stubLog) ? readFileSync(stubLog, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as { cwd: string; args: string[]; head: string | null }) : []);
  const runCut = async (repos: string[], listText: string, cutOff: CutOff | null = null) => {
    process.env.STUB_MODE = 'ship';
    const lines: string[] = [];
    const texts: string[] = [];
    const config: RunnerConfig = { repos: repos.map((folder) => ({ folder })), claude: [process.execPath, STUB] };
    const res = await runList({ config, runClaude: claudeRunner(config, () => {}), log: (l) => lines.push(l), list: parseRunList(listText), status: (t) => texts.push(t), cutOff });
    return { res, lines, texts, prompts: promptsNow() };
  };
  const deadPid = () => Number(execFileSync(process.execPath, ['-e', 'console.log(process.pid)'], { encoding: 'utf8' }).trim());
  /** Half-done work: a tracked file changed and not committed. */
  const halfDone = (folder: string) => {
    writeFileSync(join(folder, 'NOTES.md'), 'start\n');
    git(folder, 'add', '-A');
    git(folder, 'commit', '-qm', 'notes');
    git(folder, 'push', '-q', 'origin', 'main');
    writeFileSync(join(folder, 'NOTES.md'), 'start\nhalf done\n');
  };
  /** Someone else moves main on (so a pull would change the folder). */
  const moveMain = (name: string) => {
    const other = join(root, `${name}-other`);
    git(root, 'clone', '-q', join(root, `${name}-origin.git`), other);
    writeFileSync(join(other, 'OTHER.md'), 'x\n');
    git(other, 'add', '-A');
    git(other, 'commit', '-qm', 'other');
    git(other, 'push', '-q', 'origin', 'main');
    return git(other, 'rev-parse', 'HEAD');
  };

  it('a lock left by a cut-off run (an empty one of the old kind, a dead process, made before the PC started) is removed with one line, and the run starts', async () => {
    const kinds: [string, string][] = [
      ['empty', ''],
      ['dead', lockText(deadPid())],
      ['before', lockText(process.ppid, bootTime() - 3 * 3_600_000)], // a live process id, but from before the PC's last start
    ];
    for (const [k, text] of kinds) {
      const a = makeRepo(`al${k}`, backlogOf(item('AL-1', 'A')));
      writeFileSync(lockOf(a), text);
      const { res, lines } = await runCut([a], `- al${k} Batch A: AL-1\n`);
      expect(lines).toContain(`Removed a lock left by a run that was cut off: al${k}`);
      expect(res.entries.map((e) => e.outcome)).toEqual(['built']);
      expect(existsSync(lockOf(a))).toBe(false); // let go at the end
    }
  }, 120_000);

  it('a lock of a live process still blocks: nothing is removed, nothing starts', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    writeFileSync(lockOf(a), lockText(process.ppid));
    const { res, lines, prompts } = await runCut([a], '- alpha Batch A: AL-1\n');
    expect(res.started).toBe(false);
    expect(lines).toContain('Nothing started: alpha: another runner is building this repo right now.');
    expect(lines.some((l) => l.startsWith('Removed a lock'))).toBe(false);
    expect(prompts).toHaveLength(0);
    expect(readFileSync(lockOf(a), 'utf8')).toBe(lockText(process.ppid).replace(/boot .*/, readFileSync(lockOf(a), 'utf8').match(/boot .*/)![0]));
  }, 60_000);

  it('which locks are left over', () => {
    const boot = Date.parse('2026-12-17T08:00:00Z');
    const live = () => true;
    const dead = () => false;
    expect(leftOver('', { boot, alive: live })).toBe(true);
    expect(leftOver('rubbish', { boot, alive: live })).toBe(true);
    expect(leftOver(lockText(4242, boot), { boot, alive: live })).toBe(false);
    expect(leftOver(lockText(4242, boot + 30_000), { boot, alive: live })).toBe(false); // the same start, read a little apart
    expect(leftOver(lockText(4242, boot), { boot, alive: dead })).toBe(true);
    expect(leftOver(lockText(4242, boot - 3_600_000), { boot, alive: live })).toBe(true); // made before the PC's last start
    expect(leftOver('4242', { boot, alive: live })).toBe(false); // the old run lock: the id only
    expect(leftOver('4242', { boot, alive: dead })).toBe(true);
    expect(leftOver(lockText(process.pid, boot), { boot })).toBe(false); // this run's own repo lock holds
    expect(leftOver(lockText(process.pid, boot), { boot, selfGone: true })).toBe(true); // the run lock: this process is a new run
  });

  it('the run lock: one made before the PC started is left over, even if its process id is running again', () => {
    const file = join(root, 'run.lock');
    writeFileSync(file, lockText(process.ppid, bootTime() - 3 * 3_600_000));
    const got = runLock(file);
    expect('release' in got).toBe(true);
    if ('release' in got) got.release();
    writeFileSync(file, lockText(process.ppid));
    expect(runLock(file)).toEqual({ busy: process.ppid });
  });

  it('a status saying "running" is a cut-off run: saved as "cut off" (building → cut off, waiting → not reached); anything else is not', () => {
    const e = (letter: string, ...ids: string[]) => ({ repo: 'alpha', letter, ids });
    const running: RunnerStatus = {
      state: 'running', startedAt: '2026-12-17T07:00:00.000Z', updatedAt: '2026-12-17T08:10:00.000Z', endedAt: null, timeoutMinutes: 180,
      lines: [
        { entry: e('A', 'AL-1'), state: 'built', detail: '1.0.1', guess: 30, took: 25 },
        { entry: e('B', 'AL-2'), state: 'building', detail: '2026-12-17T07:40:00.000Z', guess: 40, took: null },
        { entry: e('C', 'AL-3'), state: 'waiting', detail: null, guess: 20, took: null },
      ],
    };
    const found = findCutOff(runnerStatusText(running), new Date('2026-12-17T09:00:00.000Z'))!;
    expect(found.cut).toEqual({ at: '2026-12-17T08:10:00.000Z', entry: e('B', 'AL-2') });
    expect(found.status.state).toBe('cut off');
    expect(found.status.updatedAt).toBe('2026-12-17T09:00:00.000Z'); // saved now: newer than the old report
    expect(found.status.lines.map((l) => l.state)).toEqual(['built', 'cut off', 'not reached']);
    const text = runnerStatusText(found.status);
    expect(text).toContain('Run: cut off\nCut off: 2026-12-17T08:10:00.000Z\n');
    expect(text).toContain('- alpha Batch B: AL-2 (guess 40 min) → cut off: 2026-12-17T07:40:00.000Z\n');
    expect(parseRunnerStatus(text)).toEqual(found.status);
    expect(findCutOff(runnerStatusText({ ...running, state: 'ended', endedAt: '2026-12-17T08:20:00.000Z' }))).toBeNull();
    expect(findCutOff(text)).toBeNull(); // already saved as cut off: not twice
    expect(findCutOff(null)).toBeNull();
    // cut off between two batches: no batch to go on with
    expect(findCutOff(runnerStatusText({ ...running, lines: [running.lines[0]!, running.lines[2]!] }))!.cut.entry).toBeNull();
    expect(cutOffStatus(null)).toBeNull();
  });

  it('goes on: the cut-off batch is built in its dirty folder, told first it was cut off, with no pull; another dirty folder is still skipped; earlier entries are "already built"', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A'), item('AL-2', 'B')), '# Built\n\n## 2026-12-14\n- AL-9 — Old thing (v0.9.0)\n');
    const b = makeRepo('beta', backlogOf(item('BE-1', 'A')));
    halfDone(a);
    const before = git(a, 'rev-parse', 'HEAD');
    const moved = moveMain('alpha');
    writeFileSync(join(b, 'scratch.txt'), 'x');
    const cut: CutOff = { at: '2026-12-17T08:10:00.000Z', entry: { repo: 'alpha', letter: 'A', ids: ['AL-1'] } };
    const { res, lines, texts, prompts } = await runCut([a, b], '- alpha Batch Z: AL-9\n- alpha Batch A: AL-1\n- beta Batch A: BE-1\n- alpha Batch B: AL-2\n', cut);
    expect(res.entries.map((e) => [e.label, e.outcome, !!e.continued])).toEqual([
      ['alpha · Batch Z · AL-9', 'skipped', false],
      ['alpha · Batch A · AL-1', 'built', true],
      ['beta · Batch A · BE-1', 'skipped', false],
      ['alpha · Batch B · AL-2', 'built', false],
    ]);
    expect(res.entries[0]!.why).toBe('already built (v0.9.0).');
    expect(res.entries[2]!.why).toBe('beta: the folder has changes that are not committed'); // BL-64 as before
    // the cut-off batch: a new session, told first, in the folder as it was (main was not pulled into it)
    expect(prompts).toHaveLength(2);
    const told = prompts[0]!.args.at(-1)!;
    expect(told.startsWith(`${CUT_OFF_TEXT}\n\nBuild the backlog. BacklogKit says the top batch is Batch A: AL-1.`)).toBe(true);
    expect(prompts[0]!.args).not.toContain('--resume');
    expect(prompts[0]!.args).not.toContain('--continue');
    expect(prompts[0]!.head).toBe(before);
    expect(prompts[0]!.head).not.toBe(moved);
    expect(prompts[1]!.args.at(-1)!.startsWith('Build the backlog.')).toBe(true); // the rest as usual
    expect(readFileSync(join(a, 'NOTES.md'), 'utf8').replace(/\r\n/g, '\n')).toBe('start\nhalf done\n'); // the session kept it; the runner never touched it
    // the window, the summary and the status say so
    expect(lines).toContain(`The last run was cut off while building alpha · Batch A · AL-1. It is built again in a new session, in its folder as it is (continued after a cut-off).`);
    expect(lines.some((l) => /^alpha: entry 2, continued after a cut-off: starting a new session/.test(l))).toBe(true);
    expect(lines.some((l) => /^2\. alpha · Batch A · AL-1: built, continued after a cut-off: AL-1 v/.test(l))).toBe(true);
    const sum = runListSummary(res).split('\n');
    expect(sum[1]).toMatch(/^The last run was cut off while building alpha · Batch A · AL-1\./);
    expect(sum[3]).toMatch(/^ {2}2\. alpha · Batch A · AL-1: built, continued after a cut-off \(AL-1 v1\.0\.\d+\)$/);
    const end = parseRunnerStatus(texts.at(-1)!)!;
    expect(end.lines.map((l) => `${l.state}${l.continued ? ' (continued)' : ''}`)).toEqual(['skipped', 'built (continued)', 'skipped', 'built']);
    expect(texts.some((t) => /- alpha Batch A: AL-1 \(guess none\) \[continued after a cut-off\] → building: /.test(t))).toBe(true);
  }, 180_000);

  it('the cut-off batch is no longer on the Run list: nothing special, its dirty folder is skipped as any other, and the summary says why', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    const b = makeRepo('beta', backlogOf(item('BE-1', 'A')));
    halfDone(a);
    const cut: CutOff = { at: '2026-12-17T08:10:00.000Z', entry: { repo: 'alpha', letter: 'Q', ids: ['AL-7'] } };
    const { res, prompts } = await runCut([a, b], '- alpha Batch A: AL-1\n- beta Batch A: BE-1\n', cut);
    expect(res.entries.map((e) => [e.outcome, !!e.continued])).toEqual([['skipped', false], ['built', false]]);
    expect(res.entries[0]!.why).toBe('alpha: the folder has changes that are not committed');
    expect(prompts.map((p) => p.args.at(-1)!.startsWith(CUT_OFF_TEXT))).toEqual([false]);
    expect(runListSummary(res).split('\n')[1]).toBe('The last run was cut off while building alpha Batch Q. It is no longer on the Run list, so nothing special was done: its folder is treated like any other.');
  }, 120_000);

  it('the command: RUNNER_STATUS.md says "running" → saved as "cut off" before anything else, then the cut-off batch is built in its dirty folder and the rest goes on', () => {
    const kit = makeRepo('kit', backlogOf());
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A'), item('AL-2', 'B')));
    halfDone(a);
    const seed: RunnerStatus = {
      state: 'running', startedAt: '2026-12-17T07:00:00.000Z', updatedAt: '2026-12-17T08:10:00.000Z', endedAt: null, timeoutMinutes: 180,
      lines: [
        { entry: { repo: 'alpha', letter: 'A', ids: ['AL-1'] }, state: 'building', detail: '2026-12-17T07:40:00.000Z' },
        { entry: { repo: 'alpha', letter: 'B', ids: ['AL-2'] }, state: 'waiting', detail: null },
      ],
    };
    pushState({ 'RUN_LIST.md': '# Run list\n\n- alpha Batch A: AL-1\n- alpha Batch B: AL-2\n', 'RUNNER_STATUS.md': runnerStatusText(seed) }, 'a run that was cut off');
    // a cut-off run also leaves its repo lock behind (an empty one of the old kind)
    writeFileSync(lockOf(a), '');
    const file = join(root, 'config.json');
    writeFileSync(file, JSON.stringify({ repos: [{ folder: a }], claude: [process.execPath, STUB] }));
    const out = execFileSync(process.execPath, [resolve('node_modules/tsx/dist/cli.mjs'), resolve('scripts/build-runner.ts'), file, `--run-list=${kit}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, STUB_MODE: 'ship', BACKLOGKIT_RUN_LOCK: join(root, 'run.lock') } });
    expect(out).toMatch(/The last run was cut off at .* \(the PC went off or the runner was closed\) while building alpha Batch A\. This run goes on from there\./);
    expect(out).toContain('Removed a lock left by a run that was cut off: alpha');
    expect(out).toContain('PC check: alpha: ready'); // its half-done work is not a problem for this run
    expect(out).toMatch(/1\. alpha · Batch A · AL-1: built, continued after a cut-off \(AL-1 v1\.0\.\d+\)/);
    expect(out).toMatch(/2\. alpha · Batch B · AL-2: built \(AL-2 v1\.0\.\d+\)/);
    // the status on the state branch, oldest first: the seed, then "cut off" before the new run's first report
    const bare = join(root, 'kit-origin.git');
    const saves = git(root, '--git-dir', bare, 'log', '--reverse', '--format=%H', 'runner-state', '--', 'RUNNER_STATUS.md').split('\n').map((h) => parseRunnerStatus(git(root, '--git-dir', bare, 'show', `${h}:RUNNER_STATUS.md`))!);
    expect(saves[0]!.state).toBe('running');
    expect(saves[1]!.state).toBe('cut off');
    expect(saves[1]!.cutOffAt).toBe('2026-12-17T08:10:00.000Z');
    expect(saves[1]!.lines.map((l) => l.state)).toEqual(['cut off', 'not reached']);
    expect(saves[2]!.state).toBe('running');
    const end = saves.at(-1)!;
    expect(end.state).toBe('ended');
    expect(end.lines.map((l) => `${l.state}${l.continued ? ' (continued)' : ''}`)).toEqual(['built (continued)', 'built']);
    const told = promptsNow().filter((p) => p.args.at(-1) !== 'Reply with the word OK.').map((p) => p.args.at(-1)!);
    expect(told[0]!.startsWith(CUT_OFF_TEXT)).toBe(true);
    expect(told[1]!.startsWith(CUT_OFF_TEXT)).toBe(false);
    // BL-66: the run's last word for the window's title, left next to the run lock for build-runner.cmd
    expect(readFileSync(join(root, END_FILE), 'utf8')).toBe('finished');
  }, 180_000);
});

// ---- BL-66: working, stuck or gone ----

describe('build runner: is it working, stuck or gone (BL-66)', () => {
  const stream = (...events: object[]) => events.map((e) => JSON.stringify(e)).join('\n') + '\n';
  const STEP = (text: string) => ({ type: 'assistant', message: { content: [{ type: 'text', text }] } });

  it('reads the final words and the model from the streamed output', () => {
    const out = stream({ type: 'system', subtype: 'init' }, STEP('Working.'), { type: 'result', is_error: false, result: 'Built X-1 (v1.2.0).', modelUsage: { 'claude-opus-5-5': { canonicalModel: 'claude-opus-5-5' } } });
    expect(finalResult(out)?.result).toBe('Built X-1 (v1.2.0).');
    expect(sessionWords(out)).toBe('Built X-1 (v1.2.0).');
    expect(modelUsed({ model: 'claude-opus-5-5' }, out)).toEqual({ text: 'model used: Opus 5.5', used: ['claude-opus-5-5'], warning: null });
    expect(modelUsed({ model: 'claude-opus-5-5' }, stream({ type: 'result', result: 'x', modelUsage: { 'claude-sonnet-5-5': {} } })).warning).toBe('Warning: it was asked to run on Opus 5.5 but ran on Sonnet 5.5.');
    expect(saysLimit(sessionWords(stream(STEP('a'), { type: 'result', is_error: true, result: "You've hit your limit · resets 5pm" })))).toBe(true);
    // a stream stopped before its end (the time limit): its last words are its last text message
    expect(sessionWords(stream({ type: 'system' }, STEP('First.'), STEP('Running the suite.'), { type: 'user', message: { content: [] } }))).toBe('Running the suite.');
    expect(finalResult('plain text')).toBeNull();
    expect(sessionWords('{"type":"result","result":"Built X-1."}')).toBe('Built X-1.'); // the old one-answer output still reads
  });

  it('the window’s words', () => {
    const b = { letter: 'R', ids: ['GT-66'] };
    expect(stillBuildingLine('gauntlet', b, 27 * 60_000 + 5_000, 40_000)).toBe("Still building gauntlet · Batch R (GT-66): 27 min so far. Claude's last step: 40 s ago.");
    expect(buildingTitle('gauntlet', b, 27 * 60_000)).toBe('Runner: gauntlet · Batch R · 27 min');
    expect(buildingTitle('boardkit', { letter: null, ids: ['BD-9'] }, 0)).toBe('Runner: boardkit · BD-9 · 0 min');
    expect(quietLine(15 * 60_000, 180)).toBe('No step from Claude for 15 min. It may be stuck, or running a long test. The runner does not stop it; the session time limit (180 min) still does.');
    expect(agoText(3 * 60_000 + 10_000)).toBe('3 min ago');
  });

  const watched = async (mode: string, env: Record<string, string>) => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A'), item('AL-2', 'B')));
    Object.assign(process.env, { STUB_MODE: mode, STUB_REPORT: 'asked', ...env });
    const lines: string[] = [];
    const titles: string[] = [];
    const texts: string[] = [];
    const config: RunnerConfig = { repos: [{ folder: a }], claude: [process.execPath, STUB], model: 'claude-opus-5-5' };
    try {
      const res = await runList({ config, runClaude: claudeRunner(config, () => {}), log: (l) => lines.push(l), list: parseRunList('- alpha Batch A: AL-1\n'), status: (t) => texts.push(t), title: (t) => titles.push(t), timing: { lineMs: 400, quietMs: 1500, saveMs: 600, tickMs: 50 } });
      return { res, lines, titles, texts };
    } finally {
      for (const k of ['STUB_MODE', 'STUB_REPORT', ...Object.keys(env)]) delete process.env[k];
    }
  };

  it('a session that streams steps then goes quiet: lines every few minutes, one warning, the title, status saves; never stopped for being quiet', async () => {
    const { res, lines, titles, texts } = await watched('ship', { STUB_STEPS: '2', STUB_STEP_MS: '50', STUB_QUIET_MS: '3500' });
    // it was not stopped: it went on to ship
    expect(res.entries.map((e) => e.outcome)).toEqual(['built']);
    const still = lines.filter((l) => l.startsWith('Still building '));
    expect(still.length).toBeGreaterThanOrEqual(2);
    expect(still[0]).toMatch(/^Still building alpha · Batch A \(AL-1\): 0 min so far\. Claude's last step: \d+ s ago\.$/);
    expect(lines.filter((l) => l.startsWith('No step from Claude for '))).toEqual(['No step from Claude for 0 min. It may be stuck, or running a long test. The runner does not stop it; the session time limit (180 min) still does.']);
    // the final words and the model check still come from the streamed output
    expect(lines.find((l) => l.includes('the session ended after'))).toMatch(/model used: Opus 5\.5\)\. It said:\nBuilt AL-1 \(v1\.0\.\d+\)\./);
    expect(lines.some((l) => l.startsWith('Warning:'))).toBe(false);
    // the title: what is being built and for how long, then "finished"
    expect(titles).toContain('Runner: alpha · Batch A · 0 min');
    expect(titles.at(-1)).toBe('Runner: finished');
    // the status: the four moments plus saves while it builds, each with the last sign of life
    const seen = texts.map((t) => parseRunnerStatus(t)!);
    const building = seen.filter((st) => st.lines[0]!.state === 'building');
    expect(building.length).toBeGreaterThanOrEqual(3); // the batch starts, then at least two saves of 0.6 s in 3.5 s of quiet
    for (const st of building) {
      expect(st.saveEveryMinutes).toBe(1);
      expect(st.lastSignAt).toMatch(/^\d{4}-\d\d-\d\dT/);
    }
    // while quiet, the last sign of life stays at Claude's last step while the saves go on
    // (the session's closing git output is a sign of life too, so the very last save may be newer)
    expect(building.some((st, i) => i > 1 && st.lastSignAt === building[i - 1]!.lastSignAt)).toBe(true);
    expect(Math.max(...building.map((st) => Date.parse(st.updatedAt) - Date.parse(st.lastSignAt!)))).toBeGreaterThanOrEqual(1000);
    expect(texts[1]).toContain('Saved every: 1 min while a batch builds\n');
    expect(texts[1]).toMatch(/\nLast sign of life: \d{4}-/);
  }, 90_000);

  it('a run stopped by the usage limit leaves the title at "Runner: stopped"', async () => {
    const { titles } = await watched('limit', { STUB_STEPS: '1' });
    expect(titles.at(-1)).toBe('Runner: stopped');
  }, 90_000);

  it('the status file keeps the new lines, and an old file without them reads as before', () => {
    const s: RunnerStatus = { state: 'running', startedAt: '2026-12-17T13:00:00.000Z', updatedAt: '2026-12-17T13:40:00.000Z', endedAt: null, timeoutMinutes: 180, saveEveryMinutes: 10, lastSignAt: '2026-12-17T13:36:00.000Z', lines: [{ entry: { repo: 'gauntlet', letter: 'R', ids: ['GT-66'] }, state: 'building', detail: '2026-12-17T13:13:00.000Z' }] };
    const text = runnerStatusText(s);
    expect(text).toContain('Saved every: 10 min while a batch builds\nLast sign of life: 2026-12-17T13:36:00.000Z\n');
    expect(parseRunnerStatus(text)).toEqual(s);
    const old = parseRunnerStatus(text.replace(/^(Saved every|Last sign of life): .*\n/gm, ''))!;
    expect(old.saveEveryMinutes).toBeUndefined();
    expect(old.lastSignAt).toBeUndefined();
  });
});

describe('build runner: an answer sent during the run (BL-75)', () => {
  /** The owner answers on the site: from another clone, straight to main. */
  const push = (name: string, change: (backlog: string) => string) => {
    const other = join(root, `${name}-owner`);
    if (!existsSync(other)) git(root, 'clone', '-q', join(root, `${name}-origin.git`), other);
    git(other, 'pull', '-q', '--ff-only', 'origin', 'main');
    const f = join(other, 'FEATURE_BACKLOG.md');
    writeFileSync(f, change(readFileSync(f, 'utf8').replace(/\r\n/g, '\n')));
    git(other, 'commit', '-qam', 'owner');
    git(other, 'push', '-q', 'origin', 'main');
  };
  const answer = (name: string, id: string) => push(name, (b) => answerBlocked({ backlog: b, id, answer: 'Blue', date: '2026-12-23' }).backlog);
  /** A session that stops with a question on each of these items (its Blocked note), pushed to main. */
  const ask = (folder: string, ids: string[], note = 'Blocked: which colour do you want?') => {
    const f = join(folder, 'FEATURE_BACKLOG.md');
    let b = readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
    for (const id of ids) b = b.replace(new RegExp(`(### ${id} — [\\s\\S]*?)\nSpec\\.`), `$1${note}\n\nSpec.`);
    writeFileSync(f, b);
    git(folder, 'commit', '-qam', 'question');
    git(folder, 'push', '-q', 'origin', 'main');
    return { code: 0, stdout: JSON.stringify({ type: 'result', result: 'I need your answer.' }), stderr: '', timedOut: false };
  };
  /** Runs the list; `on(call, folder)` may stand in for the nth session (1 = first), else the stub ships what it is told. */
  const go = async (folders: string[], list: string, on: (call: number, folder: string) => ReturnType<typeof ask> | void) => {
    process.env.STUB_MODE = 'ship';
    const config: RunnerConfig = { repos: folders.map((folder) => ({ folder })), claude: [process.execPath, STUB] };
    const real = claudeRunner(config, () => {});
    const told: string[] = [];
    const texts: string[] = [];
    const lines: string[] = [];
    const res = await runList({
      config,
      log: (l) => lines.push(l),
      list: parseRunList(list),
      status: (t) => texts.push(t),
      runClaude: async (folder, prompt, ms, step) => {
        told.push(`${folder.split(/[\\/]/).pop()}: ${prompt}`);
        return on(told.length, folder) ?? real(folder, prompt, ms, step);
      },
    });
    const seen = texts.map((t) => parseRunnerStatus(t)!);
    return { res, told, texts, lines, seen, states: seen.map((s) => s.lines.map((l) => `${l.state}${l.again ? ' again' : ''}`).join(', ')) };
  };
  const est = '**Estimate:** build ~10 min · suite ~5 min\n';
  const LIST = '- alpha Batch A: AL-1\n- alpha Batch B: AL-2\n- beta Batch A: BE-1\n- beta Batch B: BE-2\n';
  const two = () => [makeRepo('alpha', backlogOf(item('AL-1', 'A', est), item('AL-2', 'B', est))), makeRepo('beta', backlogOf(item('BE-1', 'A', est), item('BE-2', 'B', est)))];

  it('answered before the next batch ends: built once, at the end, with the usual copy text; the repo’s later entries stay stopped; no extra saves', async () => {
    const { res, told, states, seen, texts, lines } = await go(two(), LIST, (n, folder) => {
      if (n === 1) return ask(folder, ['AL-1']);
      if (n === 2) answer('alpha', 'AL-1');
    });
    expect(told.map((t) => t.split('.')[0])).toEqual(['alpha: Build the backlog', 'beta: Build the backlog', 'beta: Build the backlog', 'alpha: Build the backlog']);
    expect(told[3]).toBe(told[0]); // the same text as any batch
    expect(res.entries.map((e) => [e.outcome, !!e.again])).toEqual([['built', true], ['not reached', false], ['built', false], ['built', false]]);
    expect(states).toEqual([
      'waiting, waiting, waiting, waiting',
      'building, waiting, waiting, waiting',
      'stopped, waiting, waiting, waiting',
      'stopped, not reached, building, waiting',
      'stopped, not reached, built, waiting',
      'waiting again, not reached, built, building', // said with the next save
      'waiting again, not reached, built, built',
      'building again, not reached, built, built',
      'built again, not reached, built, built',
      'built again, not reached, built, built', // the run ends
    ]);
    expect(seen[5]!.lines[0]).toMatchObject({ guess: 15, took: null }); // its minutes count again
    expect(texts.at(-1)).toMatch(/^- alpha Batch A: AL-1 \(guess 15 min, took \d+ min\) \[answered during the run\] → built: 1\.0\.1$/m);
    expect(runListSummary(res).split('\n')[1]).toBe('  1. alpha · Batch A · AL-1: Answered during the run · built again (AL-1 v1.0.1)');
    expect(lines).toContain('alpha · Batch A · AL-1: its question was answered during the run. It is built once more at the end of this run.');
  }, 120_000);

  it('answered during the very last batch: found by the look before the run ends', async () => {
    const { told, res } = await go(two(), '- alpha Batch A: AL-1\n- beta Batch A: BE-1\n', (n, folder) => {
      if (n === 1) return ask(folder, ['AL-1']);
      if (n === 2) answer('alpha', 'AL-1');
    });
    expect(told).toHaveLength(3);
    expect(res.entries.map((e) => e.outcome)).toEqual(['built', 'built']);
  }, 120_000);

  it('not answered: not built again', async () => {
    const { told, res, states } = await go(two(), LIST, (n, folder) => (n === 1 ? ask(folder, ['AL-1']) : undefined));
    expect(told).toHaveLength(3);
    expect(res.entries.map((e) => e.outcome)).toEqual(['stopped', 'not reached', 'built', 'built']);
    expect(states.join()).not.toContain('again');
  }, 120_000);

  it('answered but it stops again (a new question, answered too): no third try', async () => {
    const { told, res, seen } = await go(two(), '- alpha Batch A: AL-1\n- beta Batch A: BE-1\n', (n, folder) => {
      if (n === 1) return ask(folder, ['AL-1']);
      if (n === 2) answer('alpha', 'AL-1');
      if (n === 3) {
        const r = ask(folder, ['AL-1'], 'Blocked: and how big?');
        answer('alpha', 'AL-1');
        return r;
      }
    });
    expect(told).toHaveLength(3);
    expect(res.entries[0]).toMatchObject({ outcome: 'stopped', again: true });
    expect(runListSummary(res)).toContain('Answered during the run · stopped again');
    expect(seen.at(-1)!.lines[0]).toMatchObject({ state: 'stopped', again: true, notBuilt: ['AL-1'] });
  }, 120_000);

  it('stopped for another reason: never retried, even when its plan changes', async () => {
    const { told, res } = await go(two(), LIST, (n) => {
      if (n === 1) return { code: 0, stdout: JSON.stringify({ type: 'result', result: 'A test fails.' }), stderr: '', timedOut: false };
      if (n === 2) push('alpha', (b) => b.replace('Spec.', 'Spec, now clearer.'));
    });
    expect(told).toHaveLength(3);
    expect(res.entries[0]).toMatchObject({ outcome: 'stopped' });
    expect(res.entries[0]!.again).toBeUndefined();
  }, 120_000);

  it('one of two questions answered: not built; both answered: built', async () => {
    const make = (n: string) => [makeRepo(`alpha${n}`, backlogOf(item('AL-1', 'A'), item('AL-2', 'A'))), makeRepo(`beta${n}`, backlogOf(item('BE-1', 'A')))];
    const list = (n: string) => `- alpha${n} Batch A: AL-1, AL-2\n- beta${n} Batch A: BE-1\n`;
    const one = await go(make('1'), list('1'), (n, folder) => {
      if (n === 1) return ask(folder, ['AL-1', 'AL-2']);
      answer('alpha1', 'AL-2');
    });
    expect(one.told).toHaveLength(2);
    expect(one.res.entries[0]!.outcome).toBe('stopped');
    const both = await go(make('2'), list('2'), (n, folder) => {
      if (n === 1) return ask(folder, ['AL-1', 'AL-2']);
      if (n === 2) for (const id of ['AL-1', 'AL-2']) answer('alpha2', id);
    });
    expect(both.told).toHaveLength(3);
    expect(both.res.entries[0]).toMatchObject({ outcome: 'built', again: true });
  }, 180_000);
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

describe('build runner: a second look at skipped folders (BL-79)', () => {
  const LIST = '- alpha Batch A: AL-1\n- beta Batch A: BE-1\n- beta Batch B: BE-2\n- gamma Batch A: GA-1\n';
  const repos = () => [makeRepo('alpha', backlogOf(item('AL-1', 'A'))), makeRepo('beta', backlogOf(item('BE-1', 'A'), item('BE-2', 'B'))), makeRepo('gamma', backlogOf(item('GA-1', 'A')))];
  /** Runs the list with the shipping stub; `on(nth session)` runs before each session. */
  const go = async (folders: string[], list: string, on: (call: number) => void = () => {}) => {
    process.env.STUB_MODE = 'ship';
    const config: RunnerConfig = { repos: folders.map((folder) => ({ folder })), claude: [process.execPath, STUB] };
    const real = claudeRunner(config, () => {});
    const told: string[] = [];
    const texts: string[] = [];
    const lines: string[] = [];
    const res = await runList({
      config,
      log: (l) => lines.push(l),
      list: parseRunList(list),
      status: (t) => texts.push(t),
      runClaude: async (folder, prompt, ms, step, stop) => {
        told.push(`${folder.split(/[\\/]/).pop()}: ${prompt}`);
        on(told.length);
        return real(folder, prompt, ms, step, stop);
      },
    });
    return { res, told: told.map((t) => t.split(/[.:]/)[0]), texts, lines };
  };

  it('dirty at its turn, committed by the end: built at the end, in list order, and its lines say so', async () => {
    const f = repos();
    writeFileSync(join(f[1]!, 'mine.txt'), 'x');
    const { res, told, texts, lines } = await go(f, LIST, (n) => {
      if (n !== 2) return; // the owner's own chat commits while gamma is built
      git(f[1]!, 'add', '-A');
      git(f[1]!, 'commit', '-qm', 'mine');
      git(f[1]!, 'push', '-q', 'origin', 'main');
    });
    expect(told).toEqual(['alpha', 'gamma', 'beta', 'beta']);
    expect(res.entries.map((e) => [e.outcome, !!e.late])).toEqual([['built', false], ['built', true], ['built', true], ['built', false]]);
    expect(res.folders).toEqual([]);
    const sum = runListSummary(res);
    expect(sum).toMatch(/^ {2}2\. beta · Batch A · BE-1: Skipped at first · folder was ready at the end · built \(BE-1 v1\.0\.1\)$/m);
    expect(sum).not.toContain('What to do:');
    expect(texts.at(-1)).toMatch(/^- beta Batch A: BE-1 \(guess none, took \d+ min\) \[skipped at first, folder ready at the end\] → built: 1\.0\.1$/m);
    expect(parseRunnerStatus(texts.at(-1)!)!.lines.map((l) => !!l.late)).toEqual([false, true, true, false]);
    // while the others were built, the page had them as skipped, with why
    expect(parseRunnerStatus(texts[4]!)!.lines[1]).toMatchObject({ state: 'skipped', detail: 'beta: the folder has changes that are not committed' });
    expect(lines).toContain('beta: looked again at the end: its folder is ready now. Its batches are built after all.');
    expect(existsSync(join(f[1]!, '.git', 'backlogkit-runner.lock'))).toBe(false);
  }, 120_000);

  it('still not ready: skipped once, not twice; no folder in the config is not looked at again', async () => {
    const f = repos();
    git(f[1]!, 'checkout', '-q', '-b', 'side');
    const { res, told, lines } = await go([f[0]!, f[1]!], LIST);
    expect(told).toEqual(['alpha']);
    expect(res.entries.map((e) => e.outcome)).toEqual(['built', 'skipped', 'skipped', 'skipped']);
    expect(res.entries.some((e) => e.late)).toBe(false);
    expect(lines.filter((l) => l.includes(': skipped: beta')).length).toBe(2); // one line per entry, once
    expect(lines.filter((l) => l.includes('looked again'))).toEqual(['beta: looked again at the end: its folder is still not ready, so it stays skipped.']);
    expect(runListSummary(res)).toContain('What to do: beta: switch its folder to main. gamma: add its folder');
  }, 120_000);
});

describe('build runner: a stopped batch says what is finished but not pushed (BL-80)', () => {
  /** One session that does `work` in the folder and then is stopped (or just ends). */
  const go = async (work: (folder: string) => void, timedOut = true) => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A'), item('AL-2', 'B')));
    const texts: string[] = [];
    const lines: string[] = [];
    const res = await runList({
      config: { repos: [{ folder: a }] },
      log: (l) => lines.push(l),
      list: parseRunList('- alpha Batch A: AL-1\n'),
      status: (t) => texts.push(t),
      runClaude: async (folder) => {
        work(folder);
        return { code: null, stdout: '', stderr: '', timedOut };
      },
    });
    return { a, res, lines, sum: runListSummary(res), text: texts.at(-1)!, line: parseRunnerStatus(texts.at(-1)!)!.lines[0]! };
  };
  const commit = (f: string, message: string) => {
    git(f, 'add', '-A');
    git(f, 'commit', '-qm', message);
  };
  const SAY = "AL-1 is committed on this PC but not pushed (2 commits). To finish: open Claude Code in alpha and say 'AL-1 is committed locally but not pushed. Run the full check and push.'";

  it('stopped with 2 commits not pushed and its ID in BUILT.md there: says so, with the sentence to paste; nothing is pushed', async () => {
    const { a, res, lines, sum, text, line } = await go((f) => {
      writeFileSync(join(f, 'BUILT.md'), '# Built\n\n## 2026-12-23\n- AL-1 — Thing (v1.1.0)\n');
      commit(f, 'AL-1: the secret thing');
      writeFileSync(join(f, 'x.txt'), 'x');
      commit(f, 'Fix one phone test');
    });
    expect(res.entries[0]!.outcome).toBe('stopped');
    expect(line.left).toEqual({ commits: 2, ids: ['AL-1'] });
    expect(leftSentence(line.entry, line.left)).toBe(SAY);
    expect(lines).toContain(SAY);
    expect(lines).toContain('  not pushed: Fix one phone test');
    expect(sum).toContain(SAY);
    expect(text).toContain('\n  not pushed: 2 commits; finished: AL-1\n');
    expect(text).not.toContain('secret'); // the file is public: never a commit's words
    expect(git(a, 'rev-list', '--count', 'origin/main..main')).toBe('2');
  }, 60_000);

  it('stopped with nothing committed and nothing changed: no such line', async () => {
    const { res, sum, line, text } = await go(() => {});
    expect(res.entries[0]!.left).toBeUndefined();
    expect(line.left).toBeUndefined();
    expect(sum + text).not.toMatch(/To finish|not pushed/);
  }, 60_000);

  it('stopped with files not committed: says so and names 15 at most; also when the session just ended', async () => {
    const { lines, text, line } = await go((f) => {
      for (let i = 1; i <= 17; i++) writeFileSync(join(f, `f${String(i).padStart(2, '0')}.txt`), 'x');
    }, false);
    expect(lines).toContain("17 changed files on this PC are not committed. To finish: open Claude Code in alpha and say 'Batch A (AL-1) stopped half way. Some changed files are not committed: read them first. Finish the batch, run the full check and push.'");
    expect(lines).toContain('  not committed: ?? f15.txt');
    expect(lines).not.toContain('  not committed: ?? f16.txt');
    expect(lines).toContain('  and 2 more');
    expect(text).toContain('  changed: ?? f15.txt\n  and 2 more\n');
    expect(line.left).toMatchObject({ commits: 0, ids: [], more: 2 });
    expect(line.left!.files).toHaveLength(15);
    expect(leftSentence(line.entry, line.left)).toContain('17 changed files on this PC');
  }, 60_000);

  it('6 commits, none finishing an item, and a changed file: 5 are named, and both are said', async () => {
    const { lines } = await go((f) => {
      for (let i = 1; i <= 6; i++) {
        writeFileSync(join(f, 'x.txt'), String(i));
        commit(f, `step ${i}`);
      }
      writeFileSync(join(f, 'x.txt'), 'more');
    });
    expect(lines).toContain("6 commits on this PC are not pushed. No item of this batch is finished in them. 1 changed file is not committed. To finish: open Claude Code in alpha and say 'Batch A (AL-1) stopped half way. 6 commits are not pushed. Some changed files are not committed: read them first. Finish the batch, run the full check and push.'");
    expect(lines.filter((l) => l.startsWith('  not pushed: step'))).toHaveLength(5);
    expect(lines).toContain('  and 1 more');
  }, 60_000);
});
