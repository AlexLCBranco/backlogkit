// BL-52: the build runner, against throwaway git repos (each with its own local "GitHub" bare repo) and a stub in
// place of `claude` (tests/build-runner-stub.mjs). The real claude is never run here.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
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
    expect(sums[0]!.stopped).toBe('The folder is on branch "side", not main. Switch it to main and start again.');
    expect(sums[1]!.stopped).toMatch(/changes that are not committed/);
  }, 60_000);

  it('never runs two sessions in the same repo: a second runner, or the folder twice, is refused', async () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    writeFileSync(join(a, '.git', 'backlogkit-runner.lock'), '');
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
    expect(sums.map((s) => s.built.map((x) => x.items.map((i) => i.id)))).toEqual([[['AL-1']], [['BE-1']]]);
  }, 60_000);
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
    expect(lines[0]).toMatch(/^alpha: next is Batch A \(AL-1\)\. It would be told: Build the backlog\./);
    expect(lines[1]).toBe('beta: next is Batch A (BE-1), but a real run would stop here: The folder is on branch "side", not main. Switch it to main and start again.');
    expect(lines[2]).toBe('gamma: next is GA-1, but a real run would stop here: The folder has changes that are not committed. Commit or remove them and start again.');
    expect(lines[3]).toBe('delta: nothing to build.');
    expect(lines).toHaveLength(4);
  }, 60_000);
});

describe('build runner pieces', () => {
  it('starts claude unattended, approving by itself, never waiting for a person', () => {
    expect(claudeArgs('Build the backlog.')).toEqual(['--print', '--output-format', 'json', '--permission-mode', 'auto', '--permission-prompts', 'none', 'Build the backlog.']);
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
    try {
      return { code: 0, out: execFileSync(process.execPath, [resolve('node_modules/tsx/dist/cli.mjs'), resolve('scripts/build-runner.ts'), file, ...flags], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) };
    } catch (e) {
      const x = e as { status: number; stdout: string; stderr: string };
      return { code: x.status, out: `${x.stdout}${x.stderr}` };
    }
  };
  beforeEach(() => {
    for (const k of ['STUB_REPORT', 'STUB_REFUSE_MODEL', 'STUB_HELP']) delete process.env[k];
  });

  it('passes --model and --effort when the config sets them, and neither when it does not', () => {
    expect(claudeArgs('Go.', 'auto', { model: 'claude-opus-5-5', effort: 'Medium' })).toEqual(['--print', '--output-format', 'json', '--permission-mode', 'auto', '--permission-prompts', 'none', '--model', 'claude-opus-5-5', '--effort', 'medium', 'Go.']);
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
    const { code, out } = cli({ repos: [{ folder: a }], claude: stub(), model: 'opus-9' });
    expect(code).toBe(1);
    expect(out).toMatch(/Stopped before any session: The config's "model" is "opus-9", and Claude Code refused it/);
    expect(builds(stubLog)).toHaveLength(0);
    expect(readFileSync(join(a, 'FEATURE_BACKLOG.md'), 'utf8')).toContain('AL-1');
  }, 60_000);

  it('--dry-run prints the model and effort and runs the same check', () => {
    const a = makeRepo('alpha', backlogOf(item('AL-1', 'A')));
    const good = cli({ repos: [{ folder: a }], claude: stub(), model: 'claude-opus-5-5', effort: 'medium' }, '--dry-run');
    expect(good.code).toBe(0);
    expect(good.out).toContain('Sessions run on Opus 5.5, Medium (config: model "claude-opus-5-5", effort "medium").');
    expect(good.out).toContain('Checked: Claude Code accepts these settings.');
    expect(good.out).toMatch(/alpha: next is Batch A \(AL-1\)/);
    const bad = cli({ repos: [{ folder: a }], claude: stub(), effort: 'huge' }, '--dry-run');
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
