// BL-52: the build runner. One script on the owner's PC that builds each repo's top batch in a NEW headless Claude
// Code session, then the next batch in another new session, until nothing buildable is left or something goes wrong.
//
// Start it with scripts/build-runner.cmd (double-click), or: npx tsx scripts/build-runner.ts [--parallel] [--dry-run]
// The repo folders are in build-runner.config.json (this repo's root; never committed; see build-runner.example.json).
//
// Per repo, in a loop:
//   1. Pull main. Work out the top batch with the site's own code (src/batches.ts): the first Ready item that is not
//      blocked, or whose Blocked note waits only for items that are in BUILT.md on main (of the repos in the config).
//      Nothing buildable → this repo is finished.
//   2. Start a new headless session in that folder with exactly the text the site's copy button gives (BL-36).
//   3. When it ends, pull again: every open ID of that batch must be in BUILT.md on main. Yes → next round. No → stop
//      this repo and keep the session's last words as the reason. Never retry, never skip ahead.
// Claude Code saying the usage limit is reached stops every repo. The runner never pushes (the sessions do).
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, openSync, closeSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseBacklog, parseBuiltDays, parseIdeas } from '../lib/lists.mjs';
import { batchesOf, readyMembers } from '../src/batches';
import { codeIndex } from '../src/waits';
import type { Data, Project } from '../src/types';

// ---- config ----

export interface RunnerConfig {
  /** Each repo's folder on this PC. name defaults to the folder's name (it must be the repo's name on GitHub). */
  repos: { folder: string; name?: string }[];
  /** The claude program: a path, or [program, ...args] (tests use a stub). Default: found on this PC. */
  claude?: string | string[];
  /** How the unattended session approves its own edits and commands (owner's OK, 2026-12-15). Default "auto". */
  permissionMode?: string;
  /** Run one loop per repo side by side. Default false (one repo after the other). */
  parallel?: boolean;
  /** A session still running after this long is stopped, and so is its repo. Default 180. */
  sessionTimeoutMinutes?: number;
  /** BL-54: the model every session runs on, as Claude Code's --model takes it ("claude-opus-5-5", "opus"). Default: this PC's default. */
  model?: string;
  /** BL-54: the effort every session runs at, as Claude Code's --effort takes it ("medium"). Default: this PC's default. */
  effort?: string;
}

export const CONFIG_FILE = 'build-runner.config.json';
export const DEFAULT_PERMISSION_MODE = 'auto';

export function readConfig(text: string): RunnerConfig {
  const c = JSON.parse(text) as RunnerConfig;
  if (!Array.isArray(c?.repos) || !c.repos.length) throw new Error('The config has no "repos" list. Add each repo folder, like { "folder": "C:\\\\Users\\\\you\\\\calendarkit" }.');
  for (const r of c.repos) if (!r || typeof r.folder !== 'string' || !r.folder) throw new Error('Every repo in the config needs a "folder".');
  for (const k of ['model', 'effort'] as const)
    if (c[k] !== undefined && (typeof c[k] !== 'string' || !c[k]!.trim())) throw new Error(`The config's "${k}" must be a word in quotes, like ${k === 'model' ? '"claude-opus-5-5"' : '"medium"'}, or left out.`);
  return c;
}

// ---- reading the lists (the site's code) ----

export interface ListTexts { backlog: string | null; built: string | null; ideas: string | null }

const project = (repo: string, t: ListTexts): Project =>
  ({ repo, planned: t.backlog ? parseBacklog(t.backlog) : [], built: t.built ? parseBuiltDays(t.built) : [], ideas: t.ideas ? parseIdeas(t.ideas) : [] }) as unknown as Project;

export interface TopBatch {
  letter: string | null;
  /** The IDs the session will build (null = an item with no ID). */
  ids: (string | null)[];
  /** Exactly what the site's copy button gives for this batch. */
  text: string;
}

/** The repo's top batch, as the site works it out, from every configured repo's lists on main; null = nothing buildable. */
export function topBatch(repo: string, lists: Map<string, ListTexts>): TopBatch | null {
  const data = { projects: [...lists].map(([r, t]) => project(r, t)), unassigned: { file: false, ideas: [] } } as unknown as Data;
  const p = data.projects.find((x) => x.repo === repo);
  if (!p) return null;
  const top = batchesOf(readyMembers(p, codeIndex(data))).find((b) => b.top);
  return top ? { letter: top.letter, ids: top.open.map((i) => i.id), text: top.copy } : null;
}

/** BUILT.md → each built ID with its version (null when its line names none). */
export function builtVersions(built: string | null): Map<string, string | null> {
  const out = new Map<string, string | null>();
  for (const d of parseBuiltDays(built ?? '')) for (const i of d.items) if (i.id && !out.has(i.id)) out.set(i.id, i.version);
  return out;
}

// ---- what a session said ----

const LIMIT = /usage limit|hit your (?:usage |session |weekly )?limit|(?:5-hour|weekly|session|opus) limit (?:reached|hit)|limit reached[^\n]{0,40}reset/i;
/** Claude Code says the usage limit is reached. */
export const saysLimit = (text: string) => LIMIT.test(text);

/** The session's own words: claude --output-format json gives { result }; anything else is kept as it is. */
export function sessionWords(stdout: string, stderr = ''): string {
  let words = stdout.trim();
  try {
    const j = JSON.parse(words) as { result?: unknown };
    if (typeof j?.result === 'string') words = j.result.trim();
  } catch {
    /* plain text */
  }
  return [words, stderr.trim()].filter(Boolean).join('\n');
}

/** The end of a session's words, on one line, for the summary. */
export function lastWords(text: string, max = 400): string {
  const one = text.replace(/\s+/g, ' ').trim();
  if (!one) return '(it said nothing)';
  return one.length > max ? `…${one.slice(-max)}` : one;
}

// ---- the model (BL-54) ----

const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
const bare = (m: string) => m.trim().toLowerCase().replace(/\[.*\]$/, '');

/** "claude-opus-5-5" → "Opus 5.5"; a name it doesn't know stays as it is. */
export function modelName(model: string): string {
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/.exec(bare(model));
  if (m) return `${cap(m[1]!)} ${m[2]}${m[3] ? `.${m[3]}` : ''}`;
  return /^[a-z]+$/.test(bare(model)) ? cap(bare(model)) : model;
}

/** What the sessions are asked to run on, in plain words: "Opus 5.5, Medium" or "this PC's default model". */
export function modelText(c: Pick<RunnerConfig, 'model' | 'effort'>): string {
  const effort = c.effort ? cap(c.effort.trim().toLowerCase()) : null;
  if (c.model) return effort ? `${modelName(c.model)}, ${effort}` : modelName(c.model);
  return effort ? `this PC's default model, ${effort} effort` : "this PC's default model";
}

/** The models a session really ran on, from claude's JSON output (modelUsage); null = the output names none. */
export function reportedModels(stdout: string): string[] | null {
  try {
    const usage = (JSON.parse(stdout.trim()) as { modelUsage?: Record<string, { canonicalModel?: unknown }> })?.modelUsage;
    if (!usage || typeof usage !== 'object') return null;
    const names = Object.entries(usage).map(([k, v]) => (typeof v?.canonicalModel === 'string' && v.canonicalModel ? v.canonicalModel : k));
    return names.length ? [...new Set(names)] : null;
  } catch {
    return null;
  }
}

/** The model asked for is the one used: same name, a dated version of it, or the latest of an alias ("opus"). */
export function sameModel(asked: string, used: string): boolean {
  const a = bare(asked);
  const u = bare(used);
  return a === u || u.startsWith(`${a}-`) || (/^[a-z]+$/.test(a) && u.includes(`-${a}-`));
}

export interface SessionModel { repo: string; batch: string; asked: string; used: string[] | null; warning: string | null }

/** The "session ended" line's model part, and the warning when it ran on something else. */
export function modelUsed(config: Pick<RunnerConfig, 'model' | 'effort'>, stdout: string): { text: string; used: string[] | null; warning: string | null } {
  const used = reportedModels(stdout);
  if (!used) return { text: 'model used: not reported', used, warning: null };
  const text = `${used.length > 1 ? 'models used' : 'model used'}: ${used.map(modelName).join(', ')}`;
  const warning =
    config.model && !used.some((u) => sameModel(config.model!, u))
      ? `Warning: it was asked to run on ${modelName(config.model)} but ran on ${used.map(modelName).join(', ')}.`
      : null;
  return { text, used, warning };
}

/** The model part of the summary: every session, what it was asked for and what it ran on. */
export function modelSummary(sums: RepoSummary[]): string {
  const all = sums.flatMap((s) => s.sessions ?? []);
  if (!all.length) return 'Models: no session ran.';
  return ['Models', ...all.map((m) => `  ${m.repo} ${m.batch}: asked for ${m.asked}; ${m.used ? `ran on ${m.used.map(modelName).join(', ')}` : 'model used: not reported'}.${m.warning ? ` ${m.warning}` : ''}`)].join('\n');
}

// ---- running ----

export interface SessionResult { code: number | null; stdout: string; stderr: string; timedOut: boolean }
export type RunClaude = (folder: string, prompt: string, timeoutMs: number) => Promise<SessionResult>;

export interface BuiltBatch { letter: string | null; items: { id: string; version: string | null }[] }
export interface RepoSummary { repo: string; folder: string; built: BuiltBatch[]; stopped: string; limit?: boolean; sessions?: SessionModel[] }

const git = (folder: string, args: string[]) => execFileSync('git', ['-C', folder, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const gitShow = (folder: string, file: string): string | null => {
  try {
    return execFileSync('git', ['-C', folder, 'show', `origin/main:${file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null; // no such file on main
  }
};
const errText = (e: unknown) => lastWords(String((e as { stderr?: unknown })?.stderr || (e as Error)?.message || e), 300);

/** The repo's main, fetched; null = fetch failed. */
function readLists(folder: string): ListTexts | null {
  try {
    git(folder, ['fetch', '-q', 'origin', 'main']);
  } catch {
    return null;
  }
  return { backlog: gitShow(folder, 'FEATURE_BACKLOG.md'), built: gitShow(folder, 'BUILT.md'), ideas: gitShow(folder, 'IDEAS.md') };
}

/** Why a real run would not build in this folder (not on main, changes not committed), in plain words; null = fine. */
export function folderProblem(folder: string): string | null {
  try {
    const branch = git(folder, ['rev-parse', '--abbrev-ref', 'HEAD']);
    if (branch !== 'main') return `The folder is on branch "${branch}", not main. Switch it to main and start again.`;
    if (git(folder, ['status', '--porcelain'])) return 'The folder has changes that are not committed. Commit or remove them and start again.';
    return null;
  } catch (e) {
    return `The folder is not a git repo: ${errText(e)}`;
  }
}

/** Brings the folder to main's newest commit. A reason in plain words when it can't (then the repo stops). */
function pullMain(folder: string): string | null {
  const problem = folderProblem(folder);
  if (problem) return problem;
  try {
    git(folder, ['pull', '-q', '--ff-only', 'origin', 'main']);
    return null;
  } catch (e) {
    return `Could not pull main: ${errText(e)}`;
  }
}

/** One runner per repo: a lock file in the repo's .git folder. null = another runner holds it. */
function lock(folder: string): (() => void) | null {
  const file = join(resolve(folder, git(folder, ['rev-parse', '--git-dir'])), 'backlogkit-runner.lock');
  try {
    closeSync(openSync(file, 'wx'));
  } catch {
    return null;
  }
  return () => rmSync(file, { force: true });
}

const idText = (ids: (string | null)[]) => ids.map((i) => i ?? 'an item with no ID').join(', ');
const batchText = (b: { letter: string | null; ids: (string | null)[] }) => (b.letter ? `Batch ${b.letter} (${idText(b.ids)})` : idText(b.ids));

export interface RunOptions {
  config: RunnerConfig;
  runClaude: RunClaude;
  log: (line: string) => void;
}

/** Builds batch after batch in every configured repo. Returns one summary per repo. */
export async function runAll({ config, runClaude, log }: RunOptions): Promise<RepoSummary[]> {
  const repos = config.repos.map((r) => ({ folder: resolve(r.folder), repo: r.name ?? basename(resolve(r.folder)) }));
  const seen = new Set<string>();
  const timeoutMs = (config.sessionTimeoutMinutes ?? 180) * 60_000;
  const state = { limit: false };

  const all = () => {
    const lists = new Map<string, ListTexts>();
    for (const r of repos) {
      const t = readLists(r.folder);
      if (t) lists.set(r.repo, t);
    }
    return lists;
  };

  const runRepo = async ({ folder, repo }: { folder: string; repo: string }): Promise<RepoSummary> => {
    const sum: RepoSummary = { repo, folder, built: [], stopped: '', sessions: [] };
    const stop = (why: string) => {
      sum.stopped = why;
      log(`${repo}: ${why}`);
      return sum;
    };
    if (seen.has(folder.toLowerCase())) return stop('Skipped: this folder is in the config twice.');
    seen.add(folder.toLowerCase());
    if (!existsSync(folder)) return stop(`The folder ${folder} does not exist.`);
    let unlock: (() => void) | null;
    try {
      unlock = lock(folder);
    } catch (e) {
      return stop(`The folder is not a git repo: ${errText(e)}`);
    }
    if (!unlock) return stop('Not started: another runner is building this repo right now.');
    try {
      for (let round = 1; ; round++) {
        if (state.limit) return stop('Stopped: Claude Code hit the usage limit in another repo.');
        const pull = pullMain(folder);
        if (pull) return stop(pull);
        const lists = all();
        const own = lists.get(repo);
        if (!own) return stop('Could not read main from GitHub (git fetch failed).');
        if (own.backlog === null) return stop('Nothing left to build (this repo has no FEATURE_BACKLOG.md).');
        const top = topBatch(repo, lists);
        if (!top) return stop(sum.built.length ? 'Done: nothing left to build.' : 'Nothing to build: no Ready item can be built now.');
        if (top.ids.some((i) => !i)) return stop(`${batchText(top)} has an item with no ID, so the runner can't check it shipped. Give it an ID and start again.`);
        const ids = top.ids as string[];
        const before = builtVersions(own.built);
        if (ids.every((i) => before.has(i))) return stop(`${idText(ids)} ${ids.length === 1 ? 'is' : 'are'} already in BUILT.md but still in the backlog. Take ${ids.length === 1 ? 'it' : 'them'} out of FEATURE_BACKLOG.md and start again.`);

        log(`${repo}: round ${round}: starting a new session for ${batchText(top)} on ${modelText(config)}`);
        log(`${repo}: it is told: ${top.text}`);
        const started = Date.now();
        let res: SessionResult;
        try {
          res = await runClaude(folder, top.text, timeoutMs);
        } catch (e) {
          return stop(`Could not start Claude Code: ${errText(e)}`);
        }
        const words = sessionWords(res.stdout, res.stderr);
        const model = modelUsed(config, res.stdout);
        sum.sessions!.push({ repo, batch: batchText(top), asked: modelText(config), used: model.used, warning: model.warning });
        log(`${repo}: the session ended after ${Math.round((Date.now() - started) / 60_000)} min (exit code ${res.code}, ${model.text}). It said:\n${words || '(nothing)'}`);
        if (model.warning) log(`${repo}: ${model.warning}`);

        const after = builtVersions(readLists(folder)?.built ?? null);
        const missing = ids.filter((i) => !after.has(i));
        if (!missing.length) {
          sum.built.push({ letter: top.letter, items: ids.map((id) => ({ id, version: after.get(id) ?? null })) });
          log(`${repo}: ${batchText(top)} shipped.`);
        }
        if (saysLimit(words)) {
          state.limit = true;
          sum.limit = true;
          return stop('Stopped: Claude Code says the usage limit is reached. Everything stops. Start the runner again once the limit resets.');
        }
        if (res.timedOut) return stop(`Stopped: the session for ${batchText(top)} ran longer than ${Math.round(timeoutMs / 60_000)} min, so it was stopped.`);
        if (missing.length)
          return stop(`Stopped: ${idText(missing)} ${missing.length === 1 ? 'was' : 'were'} not in BUILT.md after the session; it said: ${lastWords(words)}`);
      }
    } finally {
      unlock();
    }
  };

  if (config.parallel) return Promise.all(repos.map(runRepo));
  const out: RepoSummary[] = [];
  for (const r of repos) out.push(await runRepo(r));
  return out;
}

/** The summary in plain words, one block per repo. */
export function summaryText(sums: RepoSummary[]): string {
  return sums
    .map((s) => {
      const built = s.built.length
        ? `Built ${s.built.length} ${s.built.length === 1 ? 'batch' : 'batches'}: ${s.built
            .map((b) => `${b.letter ? `Batch ${b.letter}: ` : ''}${b.items.map((i) => `${i.id}${i.version ? ` (v${i.version})` : ''}`).join(', ')}`)
            .join('; ')}.`
        : 'Built nothing.';
      return `${s.repo}\n  ${built}\n  ${s.stopped}`;
    })
    .join('\n');
}

/** --dry-run: each repo's next batch and the text its session would get, or why a real run would stop there. Starts nothing. */
export function dryRun(config: RunnerConfig, log: (line: string) => void): void {
  const repos = config.repos.map((r) => ({ folder: resolve(r.folder), repo: r.name ?? basename(resolve(r.folder)) }));
  const lists = new Map<string, ListTexts>();
  for (const r of repos) {
    const t = existsSync(r.folder) ? readLists(r.folder) : null;
    if (t) lists.set(r.repo, t);
  }
  for (const r of repos) {
    if (!lists.has(r.repo)) {
      log(`${r.repo}: could not read main${existsSync(r.folder) ? ' (git fetch failed).' : ` (the folder ${r.folder} does not exist).`}`);
      continue;
    }
    const top = topBatch(r.repo, lists);
    if (!top) {
      log(`${r.repo}: nothing to build.`);
      continue;
    }
    const problem = folderProblem(r.folder);
    log(problem ? `${r.repo}: next is ${batchText(top)}, but a real run would stop here: ${problem}` : `${r.repo}: next is ${batchText(top)}. It would be told: ${top.text}`);
  }
}

// ---- the real claude ----

/** The claude program on this PC: on PATH, else the newest one the Claude desktop app keeps. */
export function findClaude(env: NodeJS.ProcessEnv = process.env): string {
  try {
    const found = execFileSync(process.platform === 'win32' ? 'where' : 'which', ['claude'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split(/\r?\n/)[0]?.trim();
    if (found) return found;
  } catch {
    /* not on PATH */
  }
  const root = env.LOCALAPPDATA ? join(env.LOCALAPPDATA, 'Claude-Data') : null;
  const found: { path: string; version: number[] }[] = [];
  const dirs = (p: string) => {
    try {
      return readdirSync(p).filter((d) => statSync(join(p, d)).isDirectory());
    } catch {
      return [];
    }
  };
  if (root)
    for (const app of dirs(root))
      for (const v of dirs(join(root, app, 'claude-code')))
        for (const build of dirs(join(root, app, 'claude-code', v))) {
          const exe = join(root, app, 'claude-code', v, build, 'claude.exe');
          if (existsSync(exe)) found.push({ path: exe, version: v.split('.').map(Number) });
        }
  found.sort((a, b) => {
    for (let i = 0; i < 3; i++) if ((a.version[i] ?? 0) !== (b.version[i] ?? 0)) return (b.version[i] ?? 0) - (a.version[i] ?? 0);
    return 0;
  });
  if (found[0]) return found[0].path;
  throw new Error('Claude Code was not found on this PC. Put its path in the config as "claude".');
}

/** The flags for one unattended session (checked with `claude --help`, Claude Code 2.1.345). */
export function claudeArgs(prompt: string, permissionMode = DEFAULT_PERMISSION_MODE, choice: Pick<RunnerConfig, 'model' | 'effort'> = {}): string[] {
  // --permission-prompts none: anything the mode would still ask about is refused, so the session never waits for a person.
  return ['--print', '--output-format', 'json', '--permission-mode', permissionMode, '--permission-prompts', 'none', ...modelArgs(choice), prompt];
}

/** BL-54: --model / --effort, only when the config sets them (checked with `claude --help`, Claude Code 2.1.347). */
export const modelArgs = (c: Pick<RunnerConfig, 'model' | 'effort'>) => [...(c.model ? ['--model', c.model.trim()] : []), ...(c.effort ? ['--effort', c.effort.trim().toLowerCase()] : [])];

/** Runs the configured claude program with these arguments in this folder. */
export type ExecClaude = (args: string[], cwd: string, timeoutMs: number) => Promise<SessionResult>;

export function claudeExec(config: RunnerConfig): ExecClaude {
  const [program, ...pre] = Array.isArray(config.claude) ? config.claude : [config.claude ?? findClaude()];
  return (args, cwd, timeoutMs) =>
    new Promise((done, fail) => {
      const child = spawn(program!, [...pre, ...args], { cwd, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
      let stdout = '';
      let stderr = '';
      let timedOut = false;
      child.stdout.on('data', (d) => (stdout += d));
      child.stderr.on('data', (d) => (stderr += d));
      const timer = setTimeout(() => {
        timedOut = true;
        child.kill();
      }, timeoutMs);
      child.on('error', (e) => {
        clearTimeout(timer);
        fail(e);
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        done({ code, stdout, stderr, timedOut });
      });
    });
}

export const PROBE = 'Reply with the word OK.';

/**
 * BL-54: is the config's model and effort something this Claude Code accepts? null = yes; else one plain sentence.
 * Effort: checked against the values `claude --help` lists (Claude Code ignores an unknown one with only a warning).
 * Model: one tiny session (no tools, not saved) asked to say OK on that model; Claude Code refuses an unknown model.
 */
export async function checkModel(config: RunnerConfig, exec: ExecClaude, cwd = process.cwd()): Promise<string | null> {
  if (!config.model && !config.effort) return null;
  let help: string;
  try {
    const h = await exec(['--help'], cwd, 60_000);
    help = `${h.stdout}\n${h.stderr}`;
  } catch (e) {
    return `Could not start Claude Code to check the "model" and "effort" settings: ${errText(e)}`;
  }
  for (const k of ['model', 'effort'] as const)
    if (config[k] && !new RegExp(`--${k}\\b`).test(help))
      return `The config sets "${k}", but this Claude Code has no --${k} setting. Take "${k}" out of the config, or update Claude Code.`;
  if (config.effort) {
    const listed = /--effort\s+<[^>]*>[^(]*\(([^)]*)\)/.exec(help)?.[1]?.split(/[,\s]+/).filter(Boolean) ?? [];
    if (!listed.length) return 'Could not read from "claude --help" which "effort" values this Claude Code accepts, so the run stops. Take "effort" out of the config, or check Claude Code.';
    if (!listed.includes(config.effort.trim().toLowerCase())) return `The config's "effort" is "${config.effort}", but Claude Code only accepts: ${listed.join(', ')}.`;
  }
  if (config.model) {
    let res: SessionResult;
    try {
      res = await exec(['--print', '--output-format', 'json', ...modelArgs(config), '--tools', '', '--no-session-persistence', PROBE], cwd, 5 * 60_000);
    } catch (e) {
      return `Could not start Claude Code to check the "model" setting: ${errText(e)}`;
    }
    let failed = res.code !== 0 || res.timedOut;
    try {
      if ((JSON.parse(res.stdout.trim()) as { is_error?: unknown }).is_error === true) failed = true;
    } catch {
      failed = true; // no JSON answer: it did not run
    }
    if (failed) {
      const words = sessionWords(res.stdout, res.stderr);
      if (saysLimit(words)) return 'Claude Code says the usage limit is reached, so the "model" setting could not be checked. Start the runner again once the limit resets.';
      return `The config's "model" is "${config.model}", and Claude Code refused it: ${lastWords(words, 300)} Use a model Claude Code accepts: a name like "opus" or "sonnet", or a full name like "claude-opus-5-5".`;
    }
  }
  return null;
}

/** BL-54: says what the sessions will run on and checks it. false = stop before any session (the reason is logged). */
export async function prepare(config: RunnerConfig, exec: ExecClaude, log: (line: string) => void): Promise<boolean> {
  log(`Sessions run on ${modelText(config)}${config.model || config.effort ? ` (config: ${[config.model && `model "${config.model}"`, config.effort && `effort "${config.effort}"`].filter(Boolean).join(', ')})` : ''}.`);
  const problem = await checkModel(config, exec);
  if (problem) {
    log(`Stopped before any session: ${problem}`);
    return false;
  }
  if (config.model || config.effort) log('Checked: Claude Code accepts these settings.');
  return true;
}

export function claudeRunner(config: RunnerConfig, log: (line: string) => void, exec: ExecClaude = claudeExec(config)): RunClaude {
  const program = Array.isArray(config.claude) ? config.claude[0] : (config.claude ?? findClaude());
  log(`Claude Code: ${program} (permission mode: ${config.permissionMode ?? DEFAULT_PERMISSION_MODE})`);
  return (folder, prompt, timeoutMs) => exec(claudeArgs(prompt, config.permissionMode, config), folder, timeoutMs);
}

// ---- the command ----

async function main() {
  const args = process.argv.slice(2);
  const root = resolve(import.meta.dirname, '..');
  const configPath = args.find((a) => !a.startsWith('--')) ?? join(root, CONFIG_FILE);
  if (!existsSync(configPath)) {
    console.error(`No config at ${configPath}.\nCopy build-runner.example.json to ${CONFIG_FILE} and put your repo folders in it.`);
    process.exit(1);
  }
  const config = readConfig(readFileSync(configPath, 'utf8'));
  if (args.includes('--parallel')) config.parallel = true;

  const logDir = join(root, 'build-runner-logs');
  mkdirSync(logDir, { recursive: true });
  const logFile = join(logDir, `run-${new Date().toISOString().replace(/[:.]/g, '-')}.log`);
  const log = (line: string) => {
    const l = `[${new Date().toLocaleTimeString()}] ${line}`;
    console.log(l);
    appendFileSync(logFile, `${l}\n`);
  };
  log(`Build runner started. Log: ${logFile}`);

  const exec = claudeExec(config);
  if (!(await prepare(config, exec, log))) process.exit(1);
  if (args.includes('--dry-run')) return dryRun(config, log);

  const sums = await runAll({ config, runClaude: claudeRunner(config, log, exec), log });
  log(`Finished.\n\nSummary\n${summaryText(sums)}\n${modelSummary(sums)}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  main().catch((e) => {
    console.error(String((e as Error)?.message ?? e));
    process.exit(1);
  });
