// BL-52: the build runner. One script on the owner's PC that builds batches, each in a NEW headless Claude Code session.
//
// Start it with scripts/build-runner.cmd (double-click), or: npx tsx scripts/build-runner.ts [--all] [--parallel] [--dry-run] [--check] [--install-button | --remove-button]
// The repo folders are in build-runner.config.json (this repo's root; never committed; see build-runner.example.json).
// The config only says where each repo's folder is: its order decides nothing (BL-55).
//
// BL-55, the usual run: the runner has no plan of its own. It builds exactly the batches on the site's Run list
// (RUN_LIST.md on this repo's runner-state branch, fetched), in that order, one new session each, told that batch and its
// items (runnerText, BL-84). Before any session every listed repo must have a folder in the config and be a clean
// clone on main. Built or stuck entries are skipped with a line saying so. A batch that does not ship stops that repo's
// later entries; other repos go on. Entries for this repo (backlogkit) are refused: it can't rebuild itself while it
// runs. The runner never edits RUN_LIST.md.
//
// --all: every buildable batch of every repo in the config, repo after repo in the order "Will be built next" shows
// them on the site (its default sort, computed with the page's own code), per repo in a loop:
//   1. Pull main. Work out the top batch with the site's own code (src/batches.ts): the first Ready item that is not
//      blocked, or whose Blocked note waits only for items that are in BUILT.md on main (of the repos in the config).
//      Nothing buildable → this repo is finished.
//   2. Start a new headless session in that folder, told that batch and its items (runnerText, BL-84).
//   3. When it ends, pull again: at least one open ID of that batch must be in BUILT.md on main. Yes → next round. No → stop
//      this repo and keep the session's last words as the reason. Never retry, never skip ahead.
// Claude Code saying the usage limit is reached stops every repo. The sessions push their own work.
//
// BL-58: every run, --dry-run and --check (only the check, no session) first checks the PC (each repo in the config and
// on the run list: ready or why not; the model) and saves it to this repo's runner-state branch as RUNNER_CHECK.md, the one thing the
// runner pushes. Names and fixed reasons only, never a path. A failed push is one line; the run goes on.
//
// BL-71: the three live files are on the runner-state branch (lib/state-branch.mjs), never on main: Vercel creates no
// deployment for a save there. When the branch is missing, the first save makes it.
//
// BL-62: a run of the run list also saves RUNNER_STATUS.md to that branch (lib/runner-status.mjs) at four moments
// only: the run starts, a batch's session starts, a batch ends (built / stopped / skipped), the run ends. Names, IDs,
// versions, times and fixed words only. A failed push is one line; the run goes on. Like RUNNER_CHECK.md, a commit of
// only that file does not redeploy the site or run CI.
// BL-63: every line also carries its guessed minutes (read from the plans when the run starts: the items' build
// estimates plus the suite once) and, once finished, the minutes it really took. Same four moments, no extra pushes.
//
// BL-59: --install-button registers the link type backlogkit-runner: for this Windows user (HKCU, no admin) to run this
// repo's build-runner.cmd, with nothing from the link passed on; the site's "Start the runner" button opens it.
// --remove-button takes it out. Only one run at a time: a lock file naming the run's process (a dead one is ignored).
//
// BL-65: after a power cut (or the window closed by hand). Every lock (the run's and each repo's) holds the process id
// and when the PC was started; a lock whose process is gone, that was made before the PC's last start, or that is an
// empty file of the old kind, is removed with one line saying so. A run of the run list that finds RUNNER_STATUS.md
// saying "running" (while it holds the run lock, so no run is alive here) first saves it as "cut off". The batch
// that was being built is then built again in a NEW session, in its folder as it is (no pull, not refused for changes
// not committed or for its branch), told first that it was cut off. The runner never commits, stashes or deletes.
//
// BL-66: is it working, stuck or gone? The session's output is read as it comes (stream-json), so the runner knows when
// Claude last did a step. While a batch builds: every 5 min one "Still building …" line; the window's title says what is
// being built and for how long; after 15 min with no step one warning (the runner never stops a session for being
// quiet: the session time limit still does); every 10 min RUNNER_STATUS.md is saved again with the last sign of life.
//
// BL-83: a Run list line is the pick of a batch (repo and letter); its IDs are a copy from when it was picked. A session is
// told the items that batch has on main the moment it starts; RUNNER_STATUS.md says so when the two differ.
//
// BL-84: nobody answers a session. Its message says the named items are the whole job, that blocked items of the batch are
// left out on purpose, and to build what it can when a named one can't be built. A batch counts as built when at least one
// named item shipped; its line then says what was left out and why.
//
// BL-75: an answer sent during the run. A batch that stopped in this run on a question for the owner (its item's Blocked
// note asks something) is remembered. Each time a batch ends, and once more before the run ends, main of those repos is
// read again; when every question it stopped on is answered and the site's code says it can be built, it goes to the end of
// this run as one new session, with the usual copy text. Once only, and the only exception to "never retry".
//
// BL-78: standing in line for the PC's full check is not building. The runner looks at the line and the lock of
// scripts/full-check.mjs: the time a ticket of the session it started stands there is left out of the session time limit
// and of the minutes a batch took; a second limit (sessionWaitMinutes) stops a session that only waits. The status is
// saved at once when a wait starts and ends. Sessions get BACKLOGKIT_RUNNER=1, so their tickets go first (BL-77).
//
// BL-79: a second look. A repo skipped because its folder was not ready (changes not committed, not on main) is looked at once
// more after everything else: ready now → its entries are built as usual, in list order; else the skip stands.
//
// BL-80: when a session ends without shipping, the runner looks at what it left in the folder: commits not pushed, which
// of the batch's IDs are in BUILT.md there, files not committed. The batch's line says so, with the sentence to paste that
// finishes it. The runner never pushes a repo's code itself.
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, openSync, closeSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { uptime } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseBacklog, parseBuiltDays, parseIdeas } from '../lib/lists.mjs';
import { batchesOf, readyMembers } from '../src/batches';
import { asksOwner, codeIndex } from '../src/waits';
import { DEFAULT_SORT } from '../src/sort';
import { SELF_REFUSAL, SELF_REPO, entryLabel, pageBatches, runEntryView, stuckIds } from '../src/runList';
import { batchGuess } from '../src/runStatus';
import { RUN_LIST, parseRunList, type RunList, type RunEntry } from '../lib/run-list.mjs';
import { MAX_FILES, NOT_READY, RUNNER_CHECK, runnerCheckText, type CheckInput, type RepoState } from '../lib/runner-check.mjs';
import { ANSWERED, CONTINUED, LATE, RUNNER_STATUS, SAVE_EVERY_MINUTES, cutOffLine, cutOffStatus, leftSentence, parseRunnerStatus, runnerStatusText, leftOutText, sameIds, type Left, type LeftOutItem, type LineState, type RunnerStatus } from '../lib/runner-status.mjs';
import { LOCK, RUNNER_ENV, lockNow, queueNow, queueOf } from './full-check.mjs';
import { runEntryKey } from '../lib/run-list.mjs';
import { STATE_BRANCH, STATE_VERCEL_JSON } from '../lib/state-branch.mjs';
import { lineName } from '../src/runStatus';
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
  /** BL-78: a session that has stood in line for the PC's full check this long, all in all, is stopped. Default 180. */
  sessionWaitMinutes?: number;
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

/** changedAt: when FEATURE_BACKLOG.md last changed on main (the site's default sort, BL-55); null = unknown. */
export interface ListTexts { backlog: string | null; built: string | null; ideas: string | null; changedAt?: string | null }

const project = (repo: string, t: ListTexts): Project =>
  ({ repo, planned: t.backlog ? parseBacklog(t.backlog) : [], built: t.built ? parseBuiltDays(t.built) : [], ideas: t.ideas ? parseIdeas(t.ideas) : [], backlogChangedAt: t.changedAt ?? null }) as unknown as Project;

/** The site's data from the repos' lists on main (enough for the site's batch code). */
export const siteData = (lists: Map<string, ListTexts>): Data => ({ projects: [...lists].map(([r, t]) => project(r, t)), unassigned: { file: false, ideas: [] } }) as unknown as Data;

/** BL-55: the repos in the order "Will be built next" shows them (the site's default sort); repos with nothing to build last, as given. */
export function siteOrder(repos: string[], lists: Map<string, ListTexts>): string[] {
  const shown = [...new Set(pageBatches(siteData(lists), DEFAULT_SORT).map((b) => b.repo))].filter((r) => repos.includes(r));
  return [...shown, ...repos.filter((r) => !shown.includes(r))];
}

const idText = (ids: (string | null)[]) => ids.map((i) => i ?? 'an item with no ID').join(', ');

export interface TopBatch {
  letter: string | null;
  /** The IDs the session will build (null = an item with no ID). */
  ids: (string | null)[];
  /** What the session is told: the start of the site's copy text for this batch, then runnerText's rules (BL-84). */
  text: string;
  /** BL-84: the batch's stuck items, left out on purpose. */
  skips?: string[];
}

/**
 * BL-84: the runner's message to a session. It starts like the site's copy text ("Build Batch H. BacklogKit says Batch H
 * is GT-143."), but nobody is there to answer: a difference never stops the whole batch.
 */
export const runnerText = (says: string, ids: (string | null)[]) =>
  `${says} The build runner started this session. The items named here are the whole job: ${idText(ids)}. Items of the same batch with a \`Blocked:\` line are left out on purpose: they are not a difference. Nobody will answer a question, so never end on one (a question for the owner goes in that item's \`Blocked:\` line). If a named item is not under Ready on main, or is still blocked, leave it, build the other named items, and list what you left and why at the end of your report. Build nothing only when none of the named items can be built.`;

/** The repo's top batch, as the site works it out, from every configured repo's lists on main; null = nothing buildable. */
export function topBatch(repo: string, lists: Map<string, ListTexts>): TopBatch | null {
  const data = siteData(lists);
  const p = data.projects.find((x) => x.repo === repo);
  if (!p) return null;
  const top = batchesOf(readyMembers(p, codeIndex(data))).find((b) => b.top);
  if (!top) return null;
  const ids = top.open.map((i) => i.id);
  return { letter: top.letter, ids, text: runnerText(top.says, ids), skips: stuckIds(top) };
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

type ResultJson = { type?: unknown; result?: unknown; modelUsage?: Record<string, { canonicalModel?: unknown }>; is_error?: unknown };
const parseJson = (t: string): unknown => {
  try {
    return JSON.parse(t);
  } catch {
    return undefined;
  }
};
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * BL-66: the session's answer from claude's output: --output-format json gives one { result } object; stream-json gives
 * one event per line, the last being { type: "result", result, modelUsage }. null = no answer in it (plain text, or a
 * stream cut off before its end).
 */
export function finalResult(stdout: string): ResultJson | null {
  const whole = parseJson(stdout.trim());
  if (isObject(whole)) return whole as ResultJson;
  const lines = stdout.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    const j = parseJson(lines[i]!.trim());
    if (isObject(j) && j.type === 'result') return j as ResultJson;
  }
  return null;
}

/** BL-66: a stream with no result line (the session was stopped): its last words are its last text message. */
function lastStreamText(stdout: string): string | null {
  const lines = stdout.split(/\r?\n/);
  let stream = false;
  for (let i = lines.length - 1; i >= 0; i--) {
    const j = parseJson(lines[i]!.trim()) as { type?: unknown; message?: { content?: unknown } } | undefined;
    if (!isObject(j) || typeof j.type !== 'string') continue;
    stream = true;
    const content = j.type === 'assistant' ? j.message?.content : null;
    if (Array.isArray(content)) {
      const text = content.map((c) => (isObject(c) && c.type === 'text' && typeof c.text === 'string' ? c.text : '')).join('\n').trim();
      if (text) return text;
    }
  }
  return stream ? '' : null;
}

/** The session's own words: its result (json or stream-json output); anything else is kept as it is. */
export function sessionWords(stdout: string, stderr = ''): string {
  const r = finalResult(stdout);
  const words = typeof r?.result === 'string' ? r.result.trim() : r ? stdout.trim() : (lastStreamText(stdout) ?? stdout.trim());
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
  const usage = finalResult(stdout)?.modelUsage;
  if (!usage || typeof usage !== 'object') return null;
  const names = Object.entries(usage).map(([k, v]) => (typeof v?.canonicalModel === 'string' && v.canonicalModel ? v.canonicalModel : k));
  return names.length ? [...new Set(names)] : null;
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
export function modelSummary(sums: { sessions?: SessionModel[] }[]): string {
  const all = sums.flatMap((s) => s.sessions ?? []);
  if (!all.length) return 'Models: no session ran.';
  return ['Models', ...all.map((m) => `  ${m.repo} ${m.batch}: asked for ${m.asked}; ${m.used ? `ran on ${m.used.map(modelName).join(', ')}` : 'model used: not reported'}.${m.warning ? ` ${m.warning}` : ''}`)].join('\n');
}

// ---- running ----

export interface SessionResult { code: number | null; stdout: string; stderr: string; timedOut: boolean }
/**
 * onStep: BL-66, called each time the session shows a sign of life (a line of output). stop: BL-78, when it aborts the
 * session is stopped (timedOut); timeoutMs is only the longest it can ever last.
 */
export type RunClaude = (folder: string, prompt: string, timeoutMs: number, onStep?: () => void, stop?: AbortSignal) => Promise<SessionResult>;

export interface BuiltBatch { letter: string | null; items: { id: string; version: string | null }[] }
export interface RepoSummary { repo: string; folder: string; built: BuiltBatch[]; stopped: string; limit?: boolean; sessions?: SessionModel[] }

const git = (folder: string, args: string[]) => execFileSync('git', ['-C', folder, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const gitShow = (folder: string, file: string, branch = 'main'): string | null => showAt(folder, file, `origin/${branch}`);
const showAt = (folder: string, file: string, ref: string): string | null => {
  try {
    return execFileSync('git', ['-C', folder, 'show', `${ref}:${file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null; // no such file on main
  }
};
const errText = (e: unknown) => lastWords(String((e as { stderr?: unknown })?.stderr || (e as Error)?.message || e), 300);

/** The runner's own copy of a repo's main (a ref nobody else uses). */
const PEEK_REF = 'refs/backlogkit/main';

/**
 * The repo's main, fetched; null = fetch failed. `own`: the runner just built in this folder and nobody works there, so
 * origin/main is brought up to date too. Otherwise somebody may be working there right now (another repo's session, or the
 * owner's own chat): a plain fetch rewrites FETCH_HEAD and origin/main under them, and their `git pull` then fails
 * ("Cannot rebase onto multiple branches"). So it only writes PEEK_REF.
 */
function readLists(folder: string, own = false): ListTexts | null {
  const ref = own ? 'origin/main' : PEEK_REF;
  try {
    git(folder, own ? ['fetch', '-q', 'origin', 'main'] : ['fetch', '-q', '--refmap=', '--no-write-fetch-head', '--no-auto-maintenance', 'origin', `+refs/heads/main:${PEEK_REF}`]);
  } catch {
    return null;
  }
  let changedAt: string | null = null;
  try {
    changedAt = git(folder, ['log', '-1', '--format=%cI', ref, '--', 'FEATURE_BACKLOG.md']) || null;
  } catch {
    /* unknown: sorted last, as on the site */
  }
  return { backlog: showAt(folder, 'FEATURE_BACKLOG.md', ref), built: showAt(folder, 'BUILT.md', ref), ideas: showAt(folder, 'IDEAS.md', ref), changedAt };
}

/** BL-71: fetches this repo's state branch. false = GitHub has no such branch (nothing saved yet). Throws when GitHub can't be read. */
function fetchState(root: string): boolean {
  if (!git(root, ['ls-remote', '--heads', 'origin', `refs/heads/${STATE_BRANCH}`])) {
    git(root, ['update-ref', '-d', `refs/remotes/origin/${STATE_BRANCH}`]); // an old copy must not be read
    return false;
  }
  git(root, ['fetch', '-q', 'origin', `+refs/heads/${STATE_BRANCH}:refs/remotes/origin/${STATE_BRANCH}`]);
  return true;
}

/** BL-55: RUN_LIST.md from this repo's state branch (fetched first). null = the fetch failed; no branch or file = an empty list. */
export function readRunList(root: string): RunList | null {
  try {
    fetchState(root);
  } catch {
    return null;
  }
  return parseRunList(gitShow(root, RUN_LIST, STATE_BRANCH));
}

/** BL-64: the changed files, as `git status --porcelain` gives them (not trimmed: the first column can be a space). */
const changedFiles = (folder: string) => execFileSync('git', ['-C', folder, 'status', '--porcelain'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).split(/\r?\n/).filter((l) => l.trim());

/** BL-80: at most this many commits are named in the window. */
export const MAX_COMMITS = 5;
/** BL-80: what a session left in its folder that is not on main (fetched just before); null = nothing, or it can't be read. */
export function leftOnPc(folder: string, ids: string[]): { left: Left; commits: string[] } | null {
  try {
    const commits = git(folder, ['log', '--format=%s', 'origin/main..HEAD']).split(/\r?\n/).filter(Boolean);
    const files = changedFiles(folder);
    if (!commits.length && !files.length) return null;
    let there: string | null = null;
    try {
      there = git(folder, ['show', 'HEAD:BUILT.md']);
    } catch {
      /* no BUILT.md */
    }
    const [here, main] = [builtVersions(there), builtVersions(gitShow(folder, 'BUILT.md'))];
    return { left: { commits: commits.length, ids: ids.filter((i) => here.has(i) && !main.has(i)), ...(files.length ? { files } : {}) }, commits };
  } catch {
    return null;
  }
}
/** BL-80: the window's and the summary's lines about it: the sentence, the commits' first lines, the changed files. */
export const leftLines = (e: RunEntry, l: { left: Left; commits: string[] }): string[] => [
  leftSentence(e, l.left)!,
  ...l.commits.slice(0, MAX_COMMITS).map((c) => `  not pushed: ${c}`),
  ...(l.commits.length > MAX_COMMITS ? [`  and ${l.commits.length - MAX_COMMITS} more`] : []),
  ...fileList(l.left.files).map((f) => (f.startsWith('and ') ? `  ${f}` : `  not committed: ${f}`)),
];

/** BL-58: why a real run would not build in this folder: the reason's key (for RUNNER_CHECK.md) and the window's sentence; null = fine. */
export function folderState(folder: string): { state: 'branch' | 'dirty' | 'not-git'; text: string; files?: string[] } | null {
  try {
    const branch = git(folder, ['rev-parse', '--abbrev-ref', 'HEAD']);
    if (branch !== 'main') return { state: 'branch', text: `The folder is on branch "${branch}", not main. Switch it to main and start again.` };
    const files = changedFiles(folder);
    if (files.length) return { state: 'dirty', text: 'The folder has changes that are not committed. Commit or remove them and start again.', files };
    return null;
  } catch (e) {
    return { state: 'not-git', text: `The folder is not a git repo: ${errText(e)}` };
  }
}

/** Why a real run would not build in this folder (not on main, changes not committed), in plain words; null = fine. */
export const folderProblem = (folder: string): string | null => folderState(folder)?.text ?? null;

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

// ---- BL-65: locks that know who made them ----

/** When this PC was last started (ms since 1970), from its uptime. */
export const bootTime = () => Date.now() - uptime() * 1000;
/** Two boot times this close are the same start (uptime is read to the second, the clock may move a little). */
const BOOT_SLACK_MS = 2 * 60_000;

/** A lock's text: the process that made it and when the PC was started. */
export const lockText = (pid = process.pid, boot = bootTime()) => `pid ${pid}\nboot ${new Date(boot).toISOString()}\n`;

/** A lock's text → its process id and boot time (null: not written); null = empty or unreadable. The old run lock held the id only. */
export function readLock(text: string): { pid: number; boot: number | null } | null {
  const t = text.trim();
  if (/^\d+$/.test(t)) return Number(t) > 0 ? { pid: Number(t), boot: null } : null;
  const pid = /^pid (\d+)$/m.exec(t)?.[1];
  if (!pid || !Number(pid)) return null;
  const boot = Date.parse(/^boot (\S+)$/m.exec(t)?.[1] ?? '');
  return { pid: Number(pid), boot: Number.isNaN(boot) ? null : boot };
}

/**
 * Was this lock left by a run that is gone? Yes when it is empty (the old kind) or unreadable, when it was made before
 * the PC's last start (process ids start over after a restart), or when its process is not running. `selfGone`: a
 * lock naming this very process counts as left over (the run lock; a repo lock of this process still holds).
 */
export function leftOver(text: string, o: { boot?: number; alive?: (pid: number) => boolean; selfGone?: boolean } = {}): boolean {
  const l = readLock(text);
  if (!l) return true;
  if (l.boot !== null && l.boot < (o.boot ?? bootTime()) - BOOT_SLACK_MS) return true;
  if (l.pid === process.pid) return !!o.selfGone;
  return !(o.alive ?? alive)(l.pid);
}

/**
 * One runner per repo: a lock file in the repo's .git folder. null = another runner holds it. BL-65: a lock left by a
 * run that was cut off is removed, with one line saying so.
 */
function lock(folder: string, repo: string, log: (line: string) => void): (() => void) | null {
  const file = join(resolve(folder, git(folder, ['rev-parse', '--git-dir'])), 'backlogkit-runner.lock');
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = openSync(file, 'wx');
      writeSync(fd, lockText());
      closeSync(fd);
      return () => rmSync(file, { force: true });
    } catch {
      let text: string;
      try {
        text = readFileSync(file, 'utf8');
      } catch {
        continue; // it went away meanwhile: try again
      }
      if (!leftOver(text)) return null;
      rmSync(file, { force: true });
      log(`Removed a lock left by a run that was cut off: ${repo}`);
    }
  }
  return null;
}

const batchText = (b: { letter: string | null; ids: (string | null)[] }) => (b.letter ? `Batch ${b.letter} (${idText(b.ids)})` : idText(b.ids));

export interface RunOptions {
  config: RunnerConfig;
  runClaude: RunClaude;
  log: (line: string) => void;
  /** BL-55: this repo's folder (the runner runs from it, so it never builds there). Default: this script's repo. */
  self?: string;
  /** BL-65: the last run was cut off while building this batch: it is built again, in its folder as it is. */
  cutOff?: CutOff | null;
  /**
   * BL-62: saves RUNNER_STATUS.md's text (main: saveFile to this repo's state branch on GitHub). Called when the run starts, when
   * a batch's session starts, when a batch ends and when the run ends. Must not throw: a failed save is one log line.
   */
  status?: (text: string) => void;
  /** BL-66: how often the runner says it is still building, warns about a quiet session, and saves the status. Tests use short times. */
  timing?: Partial<Timing>;
  /** BL-78: the PC's full-check lock (its line is next to it). Default: the real one. Tests use their own. */
  fullCheckLock?: string;
  /** BL-66: sets the window's title (main: process.title). */
  title?: (text: string) => void;
}

/** BL-66: the watch on a session that is building. */
export interface Timing {
  /** "Still building …" line. */
  lineMs: number;
  /** No step from Claude this long: one warning. */
  quietMs: number;
  /** RUNNER_STATUS.md saved again (run list only). */
  saveMs: number;
  /** How often the watch looks (the title moves at this pace). */
  tickMs: number;
}
export const TIMING: Timing = { lineMs: 5 * 60_000, quietMs: 15 * 60_000, saveMs: SAVE_EVERY_MINUTES * 60_000, tickMs: 15_000 };
const timingOf = (o: Pick<RunOptions, 'timing'>): Timing => ({ ...TIMING, ...o.timing });

const mins = (ms: number) => Math.max(0, Math.floor(ms / 60_000));
/** BL-66: "40 s ago", "3 min ago". */
export const agoText = (ms: number) => (ms < 60_000 ? `${Math.max(0, Math.round(ms / 1000))} s ago` : `${mins(ms)} min ago`);
/** BL-66: the window's title while a batch builds: "Runner: gauntlet · Batch R · 27 min". */
export const buildingTitle = (repo: string, b: { letter: string | null; ids: (string | null)[] }, ms: number) => `Runner: ${repo} · ${b.letter ? `Batch ${b.letter}` : idText(b.ids)} · ${mins(ms)} min`;
/** BL-66: the window's line every 5 min while a batch builds. */
export const stillBuildingLine = (repo: string, b: { letter: string | null; ids: (string | null)[] }, ms: number, quietMs: number) =>
  `Still building ${repo} · ${batchText(b)}: ${mins(ms)} min so far. Claude's last step: ${agoText(quietMs)}.`;
/** BL-66: the window's warning, once, when Claude has done no step for a while. */
export const quietLine = (quietMs: number, timeoutMinutes: number) =>
  `No step from Claude for ${mins(quietMs)} min. It may be stuck, or running a long test. The runner does not stop it; the session time limit (${timeoutMinutes} min) still does.`;

/** BL-78: a session's time in line for the PC's full check. */
export interface WaitLog {
  /** Time in line so far, all waits together. */
  ms: number;
  /** The part of ms that was over before the wait going on now. */
  before: number;
  /** Standing in line now: since when, and which repo has the check (null: nobody right now). */
  now: { since: number; holder: string | null; pid: number } | null;
  /** How long each repo had the check while this session waited. */
  holders: Map<string, number>;
}
export const newWait = (): WaitLog => ({ ms: 0, before: 0, now: null, holders: new Map() });

/** BL-78: one look at the line at `now`; `last` = the look before. true = a wait started or ended, or another repo has the check. */
export function lookAtLine(w: WaitLog, repo: string, started: number, last: number, now: number, lock: string): boolean {
  // only a ticket of this very session: written by a session the runner started, after this one began
  const t = queueNow(queueOf(lock)).find((x) => x.runner && x.since >= started && x.repo.toLowerCase() === repo.toLowerCase());
  const was = w.now;
  if (!t) {
    w.now = null;
    w.before = w.ms;
    return !!was;
  }
  if (was && was.since !== t.since) w.before = w.ms; // a new wait since the last look
  const holder = lockNow(lock)?.repo ?? null;
  const from = was?.since === t.since ? last : t.since;
  const ms = Math.max(0, now - from);
  w.ms += ms;
  if (holder) w.holders.set(holder, (w.holders.get(holder) ?? 0) + ms);
  w.now = { since: t.since, holder, pid: t.pid };
  return was?.since !== t.since || was?.holder !== holder;
}

/** BL-78: why a session that only waited was stopped: "Stopped: waited 180 min for the full check (gauntlet had it for 95 of them)." */
export function waitedTooLong(w: WaitLog): string {
  const [most] = [...w.holders].sort((a, b) => b[1] - a[1]);
  return `Stopped: waited ${mins(w.ms)} min for the full check${most ? ` (${most[0]} had it for ${mins(most[1])} of them)` : ''}.`;
}

/** BL-78: the window's line every 5 min while a session stands in line. */
export const inLineLine = (repo: string, b: { letter: string | null; ids: (string | null)[] }, w: { since: number; holder: string | null }, builtMs: number, now: number) =>
  `${repo} · ${batchText(b)} is waiting for the full check: ${w.holder ? `${w.holder} has it` : 'nobody has it right now'}, ${mins(now - w.since)} min in line. Built for ${mins(builtMs)} min. The wait does not count against the time limit.`;
export const waitingTitle = (repo: string, b: { letter: string | null; ids: (string | null)[] }) => `Runner: ${repo} · ${b.letter ? `Batch ${b.letter}` : idText(b.ids)} · waiting for the full check`;

const ROOT = resolve(import.meta.dirname, '..');
type Repo = { folder: string; repo: string };
const configRepos = (config: RunnerConfig): Repo[] => config.repos.map((r) => ({ folder: resolve(r.folder), repo: r.name ?? basename(resolve(r.folder)) }));
/** BL-55: the repo the runner runs from: named backlogkit, or this script's own folder. */
const isSelf = (r: Repo, self: string) => r.repo.toLowerCase() === SELF_REPO || r.folder.toLowerCase() === resolve(self).toLowerCase();

/** Every configured repo's lists on main (fetched). */
function readAll(repos: Repo[]): Map<string, ListTexts> {
  const lists = new Map<string, ListTexts>();
  for (const r of repos) {
    const t = existsSync(r.folder) ? readLists(r.folder) : null;
    if (t) lists.set(r.repo, t);
  }
  return lists;
}

/** BL-67: after a session, each ID of the batch checked against BUILT.md (left out when no session ran). */
type Checked = { notBuilt: string[]; builtIds: string[] };
/** asked: BL-75, the IDs it did not build whose Blocked note now asks the owner something (left out: it stopped for another reason). */
/** leftOut: BL-84, the batch's items that were not built, and why. ok: at least one named item shipped (asked, left: about the others). */
type Shipped = { ok: true; batch: BuiltBatch; leftOut: LeftOutItem[]; asked?: string[]; left?: { left: Left; commits: string[] } } | { ok: false; why: string; check?: Checked; asked?: string[]; /** BL-80 */ left?: { left: Left; commits: string[] } };

/** BL-75: which of these IDs are planned with a Blocked note that asks the owner something. */
function askedIds(repo: string, t: ListTexts | null, ids: string[]): string[] {
  if (!t) return [];
  const items = project(repo, t).planned.flatMap((s) => s.items);
  return ids.filter((id) => items.some((i) => i.id === id && i.blocked && asksOwner(i.blockedNote?.text)));
}

/** BL-84: the batch's items that are not in BUILT.md after its session, each with a fixed reason: what main says about it now. */
function leftOutOf(repo: string, t: ListTexts | null, missing: string[], skips: string[]): LeftOutItem[] {
  const items = t ? project(repo, t).planned.filter((s) => s.kind === 'ready').flatMap((s) => s.items) : null;
  const why = (id: string): LeftOutItem['why'] => {
    const i = items?.find((x) => x.id === id);
    return i?.blocked ? 'blocked' : i || !items ? 'not built' : 'not in the plan';
  };
  return [...missing.map((id) => ({ id, why: why(id) })), ...skips.map((id) => ({ id, why: 'blocked' as const }))];
}

/** BL-78: another repo got the check: saved at most this often (a wait that starts or ends is saved at once). */
const WAIT_SAVE_MS = 2 * 60_000;

/** BL-78: a stopped session's check must not stay in line: nobody would read its answer. Only the process its own ticket names. */
function stopWaiter(w: WaitLog) {
  if (!w.now || w.now.pid === process.pid) return;
  try {
    process.kill(w.now.pid);
  } catch {
    /* it went with the session */
  }
}

/** One batch in one new session, then checks on main that every one of its IDs shipped. */
async function buildBatch(o: RunOptions, r: Repo, top: TopBatch, session: string, sessions: SessionModel[], state: { limit: boolean }, beat?: (lastStep: Date) => void, wait: WaitLog = newWait()): Promise<Shipped> {
  const { config, runClaude, log } = o;
  const ids = top.ids as string[];
  const timeoutMs = (config.sessionTimeoutMinutes ?? 180) * 60_000;
  const waitLimitMs = (config.sessionWaitMinutes ?? 180) * 60_000;
  const lock = o.fullCheckLock ?? LOCK;
  log(`${r.repo}: ${session}: starting a new session for ${batchText(top)} on ${modelText(config)}`);
  log(`${r.repo}: it is told: ${top.text}`);
  const started = Date.now();
  // BL-66: the watch: when Claude last did a step, a line every 5 min, the title, one warning when quiet, the status saves.
  const t = timingOf(o);
  const timeoutMin = Math.round(timeoutMs / 60_000);
  let lastStep = started;
  let warned = false;
  let lastSaid = started;
  let lastSave = started;
  o.title?.(buildingTitle(r.repo, top, 0));
  // BL-78: the limits count here, not in the process: the time in line is left out of the first and has its own.
  const stop = new AbortController();
  let waitedOut = false;
  let lastLook = started;
  let lastInLine = started;
  const tick = setInterval(() => {
    const now = Date.now();
    const wasWaiting = !!wait.now;
    let changed = false;
    try {
      changed = lookAtLine(wait, r.repo, started, lastLook, now, lock);
    } catch {
      /* the line can't be read this time: it counts as building */
    }
    lastLook = now;
    const builtMs = now - started - wait.ms;
    if (!stop.signal.aborted && (wait.ms >= waitLimitMs || builtMs >= timeoutMs)) {
      waitedOut = wait.ms >= waitLimitMs;
      stop.abort();
      return;
    }
    o.title?.(wait.now ? waitingTitle(r.repo, top) : buildingTitle(r.repo, top, builtMs));
    if (now - lastSaid >= t.lineMs || !!wait.now !== wasWaiting) {
      lastSaid = now;
      log(wait.now ? inLineLine(r.repo, top, wait.now, builtMs, now) : stillBuildingLine(r.repo, top, builtMs, now - lastStep));
    }
    // a wait that starts or ends is saved at once; another repo having the check, at most every 2 min
    if (beat && changed && (!!wait.now !== wasWaiting || now - lastSave >= WAIT_SAVE_MS)) {
      lastSave = now;
      beat(new Date(lastStep));
    }
    if (wait.now) lastInLine = now; // in line, being quiet is right: no warning
    if (!warned && now - Math.max(lastStep, lastInLine) >= t.quietMs) {
      warned = true;
      log(quietLine(now - lastStep, timeoutMin));
    }
    if (beat && now - lastSave >= t.saveMs) {
      lastSave = now;
      beat(new Date(lastStep));
    }
  }, Math.min(t.tickMs, timeoutMs, waitLimitMs));
  const onStep = () => {
    lastStep = Date.now();
    warned = false;
  };
  let res: SessionResult;
  try {
    res = await runClaude(r.folder, top.text, timeoutMs + waitLimitMs, onStep, stop.signal);
  } catch (e) {
    return { ok: false, why: `Could not start Claude Code: ${errText(e)}` };
  } finally {
    clearInterval(tick);
    o.title?.('Runner: working');
  }
  const words = sessionWords(res.stdout, res.stderr);
  const model = modelUsed(config, res.stdout);
  sessions.push({ repo: r.repo, batch: batchText(top), asked: modelText(config), used: model.used, warning: model.warning });
  if (res.timedOut) stopWaiter(wait);
  log(`${r.repo}: the session ended after ${Math.round((Date.now() - started) / 60_000)} min${mins(wait.ms) ? `, ${mins(wait.ms)} of them in line for the full check` : ''} (exit code ${res.code}, ${model.text}). It said:\n${words || '(nothing)'}`);
  if (model.warning) log(`${r.repo}: ${model.warning}`);

  const now = readLists(r.folder, true);
  const after = builtVersions(now?.built ?? null);
  const missing = ids.filter((i) => !after.has(i));
  const batch: BuiltBatch = { letter: top.letter, items: ids.filter((id) => after.has(id)).map((id) => ({ id, version: after.get(id) ?? null })) };
  const leftOut = leftOutOf(r.repo, now, missing, (top.skips ?? []).filter((i) => !after.has(i)));
  if (!missing.length) log(`${r.repo}: ${batchText(top)} shipped.`);
  const check: Checked = { notBuilt: missing, builtIds: ids.filter((i) => after.has(i)) };
  const found = missing.length || res.timedOut ? leftOnPc(r.folder, ids) : null;
  const left = found ? { left: found } : {};
  if (saysLimit(words)) {
    state.limit = true;
    return { ok: false, check, ...left, why: 'Stopped: Claude Code says the usage limit is reached. Everything stops. Start the runner again once the limit resets.' };
  }
  if (res.timedOut) return { ok: false, check, ...left, why: waitedOut ? waitedTooLong(wait) : `Stopped: the session for ${batchText(top)} ran longer than ${Math.round(timeoutMs / 60_000)} min, so it was stopped.${mins(wait.ms) ? ` (Its ${mins(wait.ms)} min in line for the full check are not counted.)` : ''}` };
  const asked = askedIds(r.repo, now, missing);
  // BL-84: at least one named item shipped: the batch is built, and what it left is named
  if (missing.length && missing.length < ids.length) {
    log(`${r.repo}: ${batchText(top)}: ${idText(batch.items.map((i) => i.id))} shipped. Left out: ${leftOutText(leftOut)}.`);
    return { ok: true, batch, leftOut, asked, ...left };
  }
  if (missing.length) return { ok: false, check, ...left, asked, why: `Stopped: ${idText(missing)} ${missing.length === 1 ? 'was' : 'were'} not in BUILT.md after the session; it said: ${lastWords(words)}` };
  return { ok: true, batch, leftOut };
}

/** --all: builds batch after batch in every configured repo, repos in the site's order. Returns one summary per repo, in run order. */
export async function runAll(o: RunOptions): Promise<RepoSummary[]> {
  const { config, log } = o;
  const self = o.self ?? ROOT;
  const given = configRepos(config);
  const order = siteOrder(given.map((r) => r.repo), readAll(given));
  const repos = order.flatMap((name) => given.filter((r) => r.repo === name));
  log(`Order (as "Will be built next" shows it): ${[...new Set(repos.map((r) => r.repo))].join(' → ')}`);
  const seen = new Set<string>();
  const state = { limit: false };

  const runRepo = async (r: Repo): Promise<RepoSummary> => {
    const { folder, repo } = r;
    const sum: RepoSummary = { repo, folder, built: [], stopped: '', sessions: [] };
    const stop = (why: string) => {
      sum.stopped = why;
      log(`${repo}: ${why}`);
      return sum;
    };
    if (isSelf(r, self)) return stop(`Skipped: ${SELF_REFUSAL}`);
    if (seen.has(folder.toLowerCase())) return stop('Skipped: this folder is in the config twice.');
    seen.add(folder.toLowerCase());
    if (!existsSync(folder)) return stop(`The folder ${folder} does not exist.`);
    let unlock: (() => void) | null;
    try {
      unlock = lock(folder, repo, log);
    } catch (e) {
      return stop(`The folder is not a git repo: ${errText(e)}`);
    }
    if (!unlock) return stop('Not started: another runner is building this repo right now.');
    try {
      const tried = new Set<string>();
      for (let round = 1; ; round++) {
        if (state.limit) return stop('Stopped: Claude Code hit the usage limit in another repo.');
        const pull = pullMain(folder);
        if (pull) return stop(pull);
        const lists = readAll(given);
        const own = lists.get(repo);
        if (!own) return stop('Could not read main from GitHub (git fetch failed).');
        if (own.backlog === null) return stop('Nothing left to build (this repo has no FEATURE_BACKLOG.md).');
        const top = topBatch(repo, lists);
        if (!top) return stop(sum.built.length ? 'Done: nothing left to build.' : 'Nothing to build: no Ready item can be built now.');
        if (top.ids.some((i) => !i)) return stop(`${batchText(top)} has an item with no ID, so the runner can't check it shipped. Give it an ID and start again.`);
        const ids = top.ids as string[];
        if (ids.every((i) => tried.has(i))) return stop(`Stopped: ${idText(ids)} ${ids.length === 1 ? 'was' : 'were'} left out by the session that built the rest of the batch.`); // BL-84: never a second try
        for (const i of ids) tried.add(i);
        if (ids.every((i) => builtVersions(own.built).has(i))) return stop(`${idText(ids)} ${ids.length === 1 ? 'is' : 'are'} already in BUILT.md but still in the backlog. Take ${ids.length === 1 ? 'it' : 'them'} out of FEATURE_BACKLOG.md and start again.`);
        const res = await buildBatch(o, r, top, `round ${round}`, sum.sessions!, state);
        if (res.ok) sum.built.push(res.batch);
        else {
          if (state.limit) sum.limit = true;
          return stop([res.why, ...(res.left ? leftLines({ repo, letter: top.letter, ids }, res.left) : [])].join('\n  '));
        }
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

// ---- BL-55: the run list ----

export const RUN_LIST_EMPTY = 'The run list is empty. Pick batches in BacklogKit.';
export const RUN_LIST_UNREAD = 'Could not read the run list from GitHub (git fetch failed in the backlogkit folder). Nothing started.';

export type EntryOutcome = 'built' | 'skipped' | 'stopped' | 'not reached';
/** folder: BL-64, set when the entry was skipped because its repo's folder is not ready. again: BL-75, its question was answered during the run. late: BL-79, skipped at first, its folder was ready at the end. */
export interface EntryResult { label: string; outcome: EntryOutcome; why: string; built?: BuiltBatch; folder?: FolderSkip; continued?: boolean; again?: boolean; late?: boolean; /** BL-80: what it left on the PC, line by line. */ left?: string[] }
/** folders: BL-64, the listed repos skipped for their folder, in list order. cutOff: BL-65, what the run did about a cut-off run. */
export interface RunListResult { entries: EntryResult[]; sessions: SessionModel[]; started: boolean; folders?: FolderSkip[]; cutOff?: string }

/** BL-65: the last run was cut off at `at` (its last report) while building `entry` (null: between two batches). */
export interface CutOff { at: string; entry: RunEntry | null }

/** BL-65: what the new session is told before the site's copy text, for the batch that was cut off. */
export const CUT_OFF_TEXT =
  'The session that was building this batch was cut off (the PC went off). Its work may be half done in this folder. First look: git status, git log, the branch you are on. Items of this batch already in BUILT.md on main are done. Commits that are not pushed: check them and keep them. Changes that are not committed belong to one half-finished item: read them, run that item\'s tests, keep what is right, fix or redo what is not. Delete nothing you have not read. Then finish the batch and close it out as CLAUDE.md says.';

/**
 * BL-65: RUNNER_STATUS.md's text, read when a run of the run list starts (holding the run lock, so no run is
 * alive on this PC): a "running" report means that run was cut off. → the status to save first ("cut off") and the
 * batch it was building; null = the last run was not cut off.
 */
export function findCutOff(text: string | null, now = new Date()): { status: RunnerStatus; cut: CutOff } | null {
  const status = cutOffStatus(parseRunnerStatus(text), now.toISOString());
  if (!status) return null;
  return { status, cut: { at: status.cutOffAt!, entry: cutOffLine(status)?.entry ?? null } };
}

/** BL-65: the window's line about a cut-off run. */
export const cutOffSaid = (c: CutOff) =>
  `The last run was cut off at ${new Date(c.at).toLocaleString()} (the PC went off or the runner was closed)${c.entry ? ` while building ${lineName(c.entry)}` : ''}. This run goes on from there.`;

const versionsText = (b: BuiltBatch) => b.items.map((i) => `${i.id}${i.version ? ` v${i.version}` : ''}`).join(', ');

/** BL-58: one repo on this PC: ready, the runner's own repo, or why not (its key, and the window's sentence, which may name the folder). */
function readiness(name: string, given: Repo[], self: string): { state: RepoState; text: string | null; files?: string[] } {
  const r = given.find((x) => x.repo.toLowerCase() === name.toLowerCase());
  if (!r) return name.toLowerCase() === SELF_REPO ? { state: 'own', text: null } : { state: 'no-config', text: `${name} has no folder in ${CONFIG_FILE}. Add it, like { "folder": "C:\\\\Users\\\\you\\\\${name}" }.` };
  if (isSelf(r, self)) return { state: 'own', text: null };
  if (!existsSync(r.folder)) return { state: 'missing', text: `${name}: the folder ${r.folder} does not exist.` };
  const p = folderState(r.folder);
  return p ? { state: p.state, text: `${name}: ${p.text}`, ...(p.files ? { files: p.files } : {}) } : { state: 'ready', text: null };
}

/** BL-64: a listed repo whose folder is not ready: its entries are skipped, the rest of the run goes on. */
export interface FolderSkip { repo: string; state: NotReadyState; text: string; files?: string[] }
type NotReadyState = Exclude<RepoState, 'ready' | 'own'>;

/** BL-65: the cut-off batch's folder is used as it is: changes not committed, or another branch, are its half-done work. */
const resumable = (state: RepoState, repo: string, resume?: string | null) => !!resume && resume.toLowerCase() === repo.toLowerCase() && (state === 'dirty' || state === 'branch');

/** Which listed repos can't be built here (one each, in list order); [] = every one is fine. resume: BL-65, the cut-off batch's repo. */
function listProblems(entries: RunEntry[], given: Repo[], self: string, resume?: string | null): FolderSkip[] {
  return [...new Map(entries.map((e) => [e.repo.toLowerCase(), e.repo])).values()].flatMap((repo) => {
    const r = readiness(repo, given, self);
    return r.text && r.state !== 'ready' && r.state !== 'own' && !resumable(r.state, repo, resume) ? [{ repo, state: r.state, text: r.text, ...(r.files ? { files: r.files } : {}) }] : [];
  });
}

/** BL-64: the changed files as the window and the summary show them: at most MAX_FILES, then "and N more". */
export const fileList = (files: string[] = []): string[] => [...files.slice(0, MAX_FILES), ...(files.length > MAX_FILES ? [`and ${files.length - MAX_FILES} more`] : [])];

/** BL-64: what the owner does for one skipped repo, in plain words. */
const FIX: Record<NotReadyState, string> = {
  dirty: 'commit or remove the changed files listed above',
  branch: 'switch its folder to main',
  'no-config': `add its folder to ${CONFIG_FILE}`,
  missing: `fix its folder in ${CONFIG_FILE} (that folder does not exist)`,
  'not-git': `point its folder in ${CONFIG_FILE} at the repo's clone (it is not a git repo)`,
};

/** BL-64: the summary's last line: what to do for each skipped repo; null when none was skipped for its folder. */
export function whatToDo(r: Pick<RunListResult, 'folders'>): string | null {
  const f = r.folders ?? [];
  if (!f.length) return null;
  return `What to do: ${f.map((s) => `${s.repo}: ${FIX[s.state]}.`).join(' ')} Then start the runner again${f.length > 1 ? ' to build them' : ` to build ${f[0]!.repo}`}.`;
}

/**
 * BL-58: the check RUNNER_CHECK.md saves: every repo in the config and every repo on the run list (list = null: not
 * read), ready or the fixed reason. Repo names and reason keys only: no folder path ever gets in.
 */
export function pcCheck(config: RunnerConfig, list: RunEntry[] | null, model: CheckInput['model'], self = ROOT, now = new Date(), button = buttonSetUp(), resume: string | null = null): CheckInput {
  const given = configRepos(config);
  const listed = list === null ? null : [...new Map(list.filter((e) => e.repo.toLowerCase() !== SELF_REPO).map((e) => [e.repo.toLowerCase(), e.repo])).values()];
  const names = [...new Map([...given.map((r) => r.repo), ...(listed ?? [])].map((n) => [n.toLowerCase(), n])).values()];
  return {
    checkedAt: now.toISOString(),
    model,
    listed,
    button,
    repos: names.map((repo) => {
      const r = readiness(repo, given, self);
      if (resumable(r.state, repo, resume)) return { repo, state: 'ready' as RepoState }; // BL-65: the cut-off batch's work
      return { repo, state: r.state, ...(r.files ? { files: r.files } : {}) }; // BL-64: a dirty folder's files
    }),
  };
}

// ---- BL-59: the Start button (a Windows link type) and one run at a time ----

/** The link type the site's "Start the runner" button opens (backlogkit-runner:start). Tests use another name. */
export const BUTTON_SCHEME = 'backlogkit-runner';
const classesKey = (scheme: string) => `HKCU\\Software\\Classes\\${scheme}`;
/** This repo's build-runner.cmd. */
export const runnerCmd = (root = ROOT) => join(root, 'scripts', 'build-runner.cmd');
/**
 * The fixed command Windows runs for the link: this repo's build-runner.cmd in a window, and nothing else. No %1: no
 * part of the link (an option, a path) ever reaches the runner, whatever page opens it.
 */
export const buttonCommand = (cmd = runnerCmd()) => `"${join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'cmd.exe')}" /c ""${cmd}""`;

const reg = (args: string[]) => execFileSync('reg', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });

/** Registers the link type for this Windows user only (HKCU, no admin rights). Returns the sentence to show. */
export function installButton(scheme = BUTTON_SCHEME, cmd = runnerCmd()): string {
  if (process.platform !== 'win32') return 'The Start button works only on Windows. Nothing was set up.';
  const key = classesKey(scheme);
  reg(['add', key, '/ve', '/d', 'URL:BacklogKit build runner', '/f']);
  reg(['add', key, '/v', 'URL Protocol', '/d', '', '/f']);
  reg(['add', `${key}\\shell\\open\\command`, '/ve', '/d', buttonCommand(cmd), '/f']);
  return 'Done: the Start button is set up on this PC. BacklogKit shows it in the Run list box after this check is saved. Your browser will ask before it starts the runner: choose Open.';
}

/** Takes the link type out again. Returns the sentence to show. */
export function removeButton(scheme = BUTTON_SCHEME): string {
  if (process.platform !== 'win32') return 'The Start button works only on Windows. There was nothing to remove.';
  try {
    reg(['delete', classesKey(scheme), '/f']);
    return 'Done: the Start button is removed from this PC. BacklogKit stops showing it after this check is saved.';
  } catch {
    return 'The Start button was not set up on this PC. Nothing changed.';
  }
}

/** The command registered for the link type; null = not registered. */
export function buttonRegistered(scheme = BUTTON_SCHEME): string | null {
  if (process.platform !== 'win32') return null;
  try {
    return /REG_SZ[ \t]+(.*?)\s*$/m.exec(reg(['query', `${classesKey(scheme)}\\shell\\open\\command`, '/ve']))?.[1] ?? null;
  } catch {
    return null;
  }
}

/** The button is set up: the link type runs exactly this repo's build-runner.cmd. */
export const buttonSetUp = (scheme = BUTTON_SCHEME, cmd = runnerCmd()) => buttonRegistered(scheme)?.toLowerCase() === buttonCommand(cmd).toLowerCase();

export const RUN_GOING = 'A run is already going.';
/** BL-66: the run's last word for the window's title, next to the run lock (build-runner.cmd reads it). */
export const END_FILE = 'backlogkit-runner-end.txt';

/** Is that process still running? */
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
};

/**
 * One run at a time on this PC (a double-click and the Start button alike): a lock file naming the run's process. A
 * lock whose process is gone (a crashed run) is ignored. → the release, or the process id of the run that is going.
 * BL-65: the lock also holds when the PC was started; one made before the PC's last start is left over too.
 */
export function runLock(file: string): { release: () => void } | { busy: number } {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = openSync(file, 'wx');
      writeSync(fd, lockText());
      closeSync(fd);
      return { release: () => { try { if (readLock(readFileSync(file, 'utf8'))?.pid === process.pid) rmSync(file, { force: true }); } catch { /* gone already */ } } };
    } catch {
      let text: string;
      try {
        text = readFileSync(file, 'utf8');
      } catch {
        continue; // it went away meanwhile: try again
      }
      if (!leftOver(text, { selfGone: true })) return { busy: readLock(text)!.pid };
      rmSync(file, { force: true }); // left by a run that is gone
    }
  }
  return { busy: 0 };
}

/** BL-58: the model part of the check, from prepare()'s answer (null = not checked). */
export const checkModelPart = (config: Pick<RunnerConfig, 'model' | 'effort'>, ok: boolean | null): CheckInput['model'] => ({
  text: modelText(config),
  state: !config.model && !config.effort ? 'default' : ok === null ? 'unchecked' : ok ? 'accepted' : 'refused',
});

/** BL-58: the check's lines for the runner's window. */
export const checkLines = (c: CheckInput): string[] => [
  ...c.repos.map((r) => `PC check: ${r.repo}: ${r.state === 'ready' ? 'ready' : r.state === 'own' ? "the runner's own repo (never built by it)" : `not ready: ${NOT_READY[r.state]}`}`),
  `PC check: the Start button is ${c.button ? 'set up' : 'not set up (scripts\\build-runner.cmd --install-button sets it up)'}`,
];

/**
 * BL-58: saves RUNNER_CHECK.md to the state branch on GitHub (BL-71) from `root` (this repo's clone), without touching
 * its folder: the commit is made from that branch with only that file changed (a separate index), then pushed. One retry
 * when the branch moved meanwhile. Never throws: a failure is one line in the log and the run goes on.
 */
export function saveCheck(root: string, text: string, log: (line: string) => void): boolean {
  return saveFile(root, RUNNER_CHECK, text, log, { what: 'the PC check', message: 'Runner check (build runner on the PC)', shows: 'BacklogKit shows it in the Run list box.' });
}

/**
 * BL-58 / BL-62: saves one file of this repo to its state branch on GitHub, never to main (see saveCheck; BL-71). Never throws; false = not saved
 * (one line in the log, the run goes on).
 */
export function saveFile(root: string, file: string, text: string, log: (line: string) => void, say: { what: string; message: string; shows: string }): boolean {
  let index = '';
  try {
    index = join(resolve(root, git(root, ['rev-parse', '--git-dir'])), `backlogkit-${file.toLowerCase().replace(/[^a-z]/g, '')}.index`);
  } catch (e) {
    log(`Could not save ${say.what} to GitHub (${file}): ${errText(e)} The run goes on.`);
    return false;
  }
  const withIndex = (args: string[], input?: string) =>
    execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', input, env: { ...process.env, GIT_INDEX_FILE: index }, stdio: ['pipe', 'pipe', 'pipe'] }).trim();
  let why = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const base = fetchState(root) ? git(root, ['rev-parse', `origin/${STATE_BRANCH}`]) : null; // null: this save makes the branch
      withIndex(['read-tree', base ?? '--empty']);
      for (const [path, body] of [[file, text], ['vercel.json', STATE_VERCEL_JSON]] as const) {
        const blob = withIndex(['hash-object', '-w', '--stdin'], body);
        withIndex(['update-index', '--add', '--cacheinfo', `100644,${blob},${path}`]);
      }
      const tree = withIndex(['write-tree']);
      if (base && tree === git(root, ['rev-parse', `${base}^{tree}`])) return true; // nothing new
      const commit = withIndex(['commit-tree', tree, ...(base ? ['-p', base] : []), '-m', say.message], '');
      git(root, ['push', '-q', 'origin', `${commit}:refs/heads/${STATE_BRANCH}`]);
      log(`Saved ${say.what} to GitHub (${file}). ${say.shows}`);
      return true;
    } catch (e) {
      why = errText(e);
    } finally {
      rmSync(index, { force: true });
    }
  }
  log(`Could not save ${say.what} to GitHub (${file}): ${why} The run goes on.`);
  return false;
}

/** BL-62: the newest version a built batch shipped (what its status line shows), or null. */
function newestVersion(b: BuiltBatch): string | null {
  const nums = (v: string) => v.split('.').map(Number);
  const vs = b.items.map((i) => i.version).filter((v): v is string => !!v && /^\d+\.\d+\.\d+$/.test(v));
  return vs.sort((a, c) => {
    const [x, y] = [nums(a), nums(c)];
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return y[i]! - x[i]!;
    return 0;
  })[0] ?? null;
}

/** BL-75: how the window names what became of a batch whose question was answered during the run. */
const againText = (o: EntryOutcome) => `${ANSWERED} · ${o === 'built' || o === 'stopped' ? `${o} again` : o}`;
/** What became of an entry, with why it came back when it did (BL-75, BL-79). */
const outcomeText = (e: Pick<EntryResult, 'outcome' | 'again' | 'late'>) => (e.again ? againText(e.outcome) : e.late ? `${LATE} · ${e.outcome}` : e.outcome);
/** BL-79: folders that may well be ready later in the run (the owner's own chat commits its work). */
const looksAgain = (f: FolderSkip) => f.state === 'dirty' || f.state === 'branch';

/** BL-62: a stopped batch's reason as its status line shows it: the session's last line, else the reason itself. */
export function lastLine(why: string): string {
  const said = why.split('; it said: ')[1];
  const lines = (said ?? why).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return lines.at(-1) ?? why;
}

/** BL-55: builds exactly the run list's batches, in its order. */
export async function runList(o: RunOptions & { list: RunList }): Promise<RunListResult> {
  const { config, log, list } = o;
  const self = o.self ?? ROOT;
  const given = configRepos(config);
  const sessions: SessionModel[] = [];
  const results: EntryResult[] = [];
  if (list.bad.length) log(`These lines of ${RUN_LIST} can't be read, so they are left out: ${list.bad.join(' | ')}`);
  if (!list.entries.length) {
    log(RUN_LIST_EMPTY);
    return { entries: [], sessions, started: false };
  }
  const label = (e: RunEntry) => entryLabel(e.repo, e.letter, e.ids);
  log(`Run list (${list.entries.length}): ${list.entries.map(label).join(' → ')}`);
  const folderOf = (e: RunEntry) => given.find((x) => x.repo.toLowerCase() === e.repo.toLowerCase())!;
  const selfEntry = (e: RunEntry) => e.repo.toLowerCase() === SELF_REPO || (!!folderOf(e) && isSelf(folderOf(e), self));
  // BL-65: the batch the last run was building when it was cut off, if it is still on the list: built again first thing
  // in its turn, in its folder as it is. Not on the list any more: nothing special (BL-64's rule), and the summary says why.
  const cutKey = o.cutOff?.entry ? runEntryKey(o.cutOff.entry) : null;
  const cutAt = cutKey ? list.entries.findIndex((e) => runEntryKey(e) === cutKey) : -1;
  const cutEntry = cutAt >= 0 ? list.entries[cutAt]! : null;
  const cutNote = o.cutOff?.entry
    ? cutEntry
      ? `The last run was cut off while building ${label(cutEntry)}. It is built again in a new session, in its folder as it is (${CONTINUED}).`
      : `The last run was cut off while building ${lineName(o.cutOff.entry)}. It is no longer on the Run list, so nothing special was done: its folder is treated like any other.`
    : undefined;
  if (cutNote) log(cutNote);
  const withCut = <T extends object>(r: T): T & { cutOff?: string } => (cutNote ? { ...r, cutOff: cutNote } : r);
  /** BL-65: this repo's folder still holds the cut-off batch's half-done work (changes not committed, or another branch). */
  const holdsCut = (r: Repo) => !!cutEntry && folderOf(cutEntry)?.folder === r.folder && resumable(folderState(r.folder)?.state ?? 'ready', r.repo, r.repo);
  // BL-64: a repo whose folder is not ready skips only its own entries; every other entry runs in its order.
  const folders = listProblems(list.entries, given, self, cutEntry && folderOf(cutEntry) ? cutEntry.repo : null);
  const skipOf = (e: RunEntry) => folders.find((f) => f.repo.toLowerCase() === e.repo.toLowerCase());
  const skipWhy = (f: FolderSkip) => `${f.repo}: ${NOT_READY[f.state]}`;
  const sayFolder = (head: string, f: FolderSkip) => {
    log(`${head}${f.text}`);
    for (const l of fileList(f.files)) log(`  ${l}`);
  };
  if (folders.length && list.entries.every((e) => selfEntry(e) || skipOf(e))) {
    for (const f of folders) sayFolder('Nothing started: ', f);
    const entries = list.entries.map((e): EntryResult => {
      const f = skipOf(e);
      return f ? { label: label(e), outcome: 'skipped', why: skipWhy(f), folder: f } : { label: label(e), outcome: 'skipped', why: SELF_REFUSAL };
    });
    return withCut({ entries, sessions, started: false, folders });
  }
  for (const f of folders) sayFolder(`Skipped, the other repos go on${looksAgain(f) ? ' (the runner looks at it again at the end)' : ''}: `, f);
  const locks: (() => void)[] = [];
  let finished = false; // BL-66: the run went through its list (the window's title says "finished", else "stopped")
  let statusEnd: (() => void) | null = null; // BL-62: set once the run has really started
  try {
    for (const r of [...new Map(list.entries.filter((e) => e.repo.toLowerCase() !== SELF_REPO && !skipOf(e)).map((e) => [folderOf(e).folder.toLowerCase(), folderOf(e)])).values()]) {
      const unlock = lock(r.folder, r.repo, log);
      if (!unlock) {
        log(`Nothing started: ${r.repo}: another runner is building this repo right now.`);
        return withCut({ entries: list.entries.map((e): EntryResult => ({ label: label(e), outcome: 'not reached', why: `nothing started: another runner is building ${r.repo}` })), sessions, started: false, folders });
      }
      locks.push(unlock);
    }
    const state = { limit: false };
    const stopped = new Map<string, string>(); // repo → the entry it stopped at
    // BL-62: what BacklogKit shows while the run goes (RUNNER_STATUS.md), saved at four moments only.
    const now = () => new Date().toISOString();
    // BL-63: each line's guess, read from the plans on main once, when the run starts.
    let known = readAll(given); // BL-75: the lists as last read
    const plans = siteData(known);
    const status: RunnerStatus = { state: 'running', startedAt: now(), updatedAt: now(), endedAt: null, timeoutMinutes: config.sessionTimeoutMinutes ?? 180, saveEveryMinutes: Math.max(1, Math.round(timingOf(o).saveMs / 60_000)), lines: list.entries.map((entry) => ({ entry, state: 'waiting', detail: null, guess: batchGuess(plans, entry), took: null })) };
    const checkNow = () => {
      try {
        const c = lockNow(o.fullCheckLock ?? LOCK);
        return c?.since ? { repo: c.repo, since: new Date(c.since).toISOString() } : null;
      } catch {
        return null;
      }
    };
    const report = () => {
      status.updatedAt = now();
      const c = status.state === 'running' ? checkNow() : null; // BL-78: who has the full check
      if (c) status.fullCheck = c;
      else delete status.fullCheck;
      o.status?.(runnerStatusText(status));
    };
    const mark = (n: number, s: LineState, detail: string | null, took: number | null = null) => Object.assign(status.lines[n]!, { state: s, detail, took });
    statusEnd = () => {
      for (const l of status.lines) if (l.state === 'waiting' || l.state === 'building') Object.assign(l, { state: 'not reached', detail: l.state === 'building' ? 'the run ended while it was being built' : null });
      Object.assign(status, { state: 'ended', endedAt: now() });
      report();
    };
    report();
    const asked = new Map<number, string[]>(); // BL-75: entry → the IDs it stopped on with a question
    const back: number[] = []; // BL-75: entries whose question is answered, waiting for their turn at the end
    /** BL-75: reads main of the repos that wait for an answer again; an answered batch that can be built comes back. */
    const lookForAnswers = () => {
      if (state.limit || !asked.size) return;
      const lists = new Map(known);
      for (const n of asked.keys()) {
        const r = folderOf(list.entries[n]!);
        const t = readLists(r.folder);
        if (t) lists.set(r.repo, t);
      }
      known = lists;
      const data = siteData(lists);
      for (const [n, ids] of asked) {
        const e = { ...list.entries[n]!, repo: folderOf(list.entries[n]!).repo };
        const v = runEntryView(data, e);
        const built = builtVersions(lists.get(e.repo)?.built ?? null);
        if (v.state !== 'ready' || !ids.every((id) => v.ids.includes(id) || built.has(id))) continue;
        asked.delete(n); // once only
        back.push(n);
        const l = status.lines[n]!;
        for (const k of ['notBuilt', 'builtIds', 'continued', 'waited', 'left', 'nowIds', 'leftOut'] as const) delete l[k];
        Object.assign(l, { state: 'waiting', detail: null, took: null, guess: batchGuess(data, { ...e, ids: v.ids }), again: true });
        log(`${label(list.entries[n]!)}: its question was answered during the run. It is built once more at the end of this run.`);
      }
    };
    /** One entry of the list; again: BL-75, its second and last time; late: BL-79, its folder was ready at the end. */
    const work = async (n: number, e: RunEntry, again = false, late = false): Promise<void> => {
      const name = label(e);
      const began = Date.now(); // BL-63: the minutes this line really took
      let cont = false; // BL-65: this line's session continues a cut-off one
      const wait = newWait(); // BL-78: its time in line for the PC's full check
      /** BL-78: the line's words about that time (ended: the session is over). */
      const markWait = (ended = false) => {
        const l = status.lines[n]!;
        for (const k of ['waited', 'waitingSince', 'waitingFor'] as const) delete l[k];
        const min = mins(ended || !wait.now ? wait.ms : wait.before);
        if (min) l.waited = min;
        if (ended || !wait.now) return;
        l.waitingSince = new Date(wait.now.since).toISOString();
        if (wait.now.holder) l.waitingFor = wait.now.holder;
      };
      const done = (outcome: EntryOutcome, why: string, built?: BuiltBatch, folder?: FolderSkip) => {
        results[n] = { label: name, outcome, why, ...(built ? { built } : {}), ...(folder ? { folder } : {}), ...(cont ? { continued: true } : {}), ...(again ? { again: true } : late ? { late: true } : {}) };
        log(`${n + 1}. ${name}: ${outcomeText(results[n]!)}${cont ? `, ${CONTINUED}` : ''}${why ? `: ${why}` : ''}`);
        // BL-62: a batch ended. "not reached" lines are saved with the next report (the run's end at the latest).
        mark(n, outcome, outcome === 'built' ? (built ? newestVersion(built) : null) : outcome === 'stopped' ? lastLine(why) : why || null, outcome === 'not reached' ? null : Math.round((Date.now() - began - wait.ms) / 60_000));
        markWait(true);
        if (outcome !== 'not reached') report();
      };
      if (selfEntry(e)) {
        done('skipped', SELF_REFUSAL);
        return;
      }
      const skip = skipOf(e); // BL-64: only this repo's entries; the others go on
      if (skip) {
        done('skipped', skipWhy(skip), undefined, skip);
        return;
      }
      if (state.limit) {
        done('not reached', 'Claude Code hit the usage limit.');
        return;
      }
      const r = folderOf(e);
      if (!again && stopped.has(r.repo)) {
        done('not reached', `${r.repo} stopped at ${stopped.get(r.repo)}.`);
        return;
      }
      // BL-65: the cut-off batch's folder is used as it is (no pull: its half-done work stays); an earlier entry of that
      // repo waits while the folder still holds that work.
      const isCut = !again && n === cutAt;
      const held = !again && !isCut && n < cutAt && holdsCut(r);
      const pull = isCut || held ? null : pullMain(r.folder);
      if (pull) {
        stopped.set(r.repo, name);
        done('stopped', pull);
        return;
      }
      const lists = readAll(given);
      known = lists;
      if (!lists.has(r.repo)) {
        stopped.set(r.repo, name);
        done('stopped', 'Could not read main from GitHub (git fetch failed).');
        return;
      }
      const v = runEntryView(siteData(lists), { ...e, repo: r.repo });
      if (v.state === 'built') {
        done('skipped', `already built${v.version ? ` (v${v.version})` : ''}.`);
        return;
      }
      if (v.state !== 'ready') {
        done('skipped', v.why ?? 'it can not be built now.');
        return;
      }
      if (held) {
        done('skipped', `${r.repo}'s folder holds the half-done work of ${label(cutEntry!)}, which was cut off and comes later on the list. Start the runner again once it is built.`);
        return;
      }
      cont = isCut;
      // BL-83: the batch changed since it was picked: it is built as it is now
      if (sameIds(e.ids, v.ids)) delete status.lines[n]!.nowIds;
      else {
        Object.assign(status.lines[n]!, { nowIds: v.ids, guess: batchGuess(siteData(lists), { ...e, ids: v.ids }) });
        log(`${name}: its items now are ${v.ids.join(', ')} (it was picked as ${e.ids.join(', ')}). It is built as it is now.`);
      }
      const skips: LeftOutItem[] = v.skips.map((id) => ({ id, why: 'blocked' }));
      if (skips.length) status.lines[n]!.leftOut = skips; // BL-84
      else delete status.lines[n]!.leftOut;
      mark(n, 'building', now());
      if (cont) status.lines[n]!.continued = true;
      status.lastSignAt = status.lines[n]!.detail!; // BL-66: the session starts: its first sign of life
      report();
      const text = cont ? `${CUT_OFF_TEXT}\n\n${runnerText(v.says!, v.ids)}` : runnerText(v.says!, v.ids);
      // BL-66: every 10 min while it builds, the status is saved again with Claude's last step.
      const beat = (lastStep: Date) => {
        status.lastSignAt = lastStep.toISOString();
        markWait();
        report();
      };
      const res = await buildBatch(o, r, { letter: e.letter, ids: v.ids, text, skips: v.skips }, cont ? `entry ${n + 1}, ${CONTINUED}` : again ? `entry ${n + 1}, ${ANSWERED}` : late ? `entry ${n + 1}, ${LATE}` : `entry ${n + 1}`, sessions, state, beat, wait);
      const keepLeft = () => {
        if (!res.left) return;
        results[n]!.left = leftLines({ ...e, repo: r.repo, ids: v.ids }, res.left);
        for (const l of results[n]!.left!) log(l);
      };
      if (!again && res.asked?.length) asked.set(n, res.asked); // BL-75
      if (res.left) status.lines[n]!.left = res.left.left; // BL-80
      if (res.ok) {
        if (res.leftOut.length) status.lines[n]!.leftOut = res.leftOut; // BL-84
        else delete status.lines[n]!.leftOut;
        done('built', `${versionsText(res.batch)}${res.leftOut.length ? `; left out: ${leftOutText(res.leftOut)}` : ''}`, res.batch);
        keepLeft();
      } else {
        stopped.set(r.repo, name);
        if (res.check) Object.assign(status.lines[n]!, res.check); // BL-67: which IDs are in BUILT.md, which are not
        done('stopped', res.why);
        keepLeft();
      }
      lookForAnswers(); // BL-75: a batch ended
    };
    for (const [n, e] of list.entries.entries()) await work(n, e);
    // BL-75: the answered batches, after everything else; one more look before the run ends.
    const answered = async () => {
      for (;;) {
        if (!back.length) lookForAnswers();
        const n = back.shift();
        if (n === undefined) break;
        await work(n, list.entries[n]!, true);
      }
    };
    await answered();
    // BL-79: the repos skipped for their folder, once more, in list order.
    for (const f of folders.filter(looksAgain)) {
      if (state.limit) break;
      const r = folderOf(list.entries.find((e) => skipOf(e) === f)!);
      if (folderState(r.folder)) {
        log(`${f.repo}: looked again at the end: its folder is still not ready, so it stays skipped.`);
        continue;
      }
      const unlock = lock(r.folder, r.repo, log);
      if (!unlock) {
        log(`${f.repo}: looked again at the end: another runner is building this repo right now, so it stays skipped.`);
        continue;
      }
      locks.push(unlock);
      log(`${f.repo}: looked again at the end: its folder is ready now. Its batches are built after all.`);
      const mine = [...list.entries.entries()].filter(([, e]) => skipOf(e) === f);
      folders.splice(folders.indexOf(f), 1);
      for (const [n] of mine) Object.assign(status.lines[n]!, { state: 'waiting', detail: null, took: null, late: true });
      for (const [n, e] of mine) await work(n, e, false, true);
    }
    await answered(); // a batch of these may have asked something, answered meanwhile
    if (!state.limit) finished = true;
    return withCut({ entries: results, sessions, started: true, folders });
  } finally {
    o.title?.(finished ? 'Runner: finished' : 'Runner: stopped'); // BL-66
    statusEnd?.();
    for (const unlock of locks) unlock();
  }
}

/**
 * The run list's summary: every entry, built (version), skipped (why), stopped (why) or not reached. BL-64: an entry
 * skipped for its folder says "skipped: <repo>: <reason>" with the changed files under it, and the last line says what
 * to do for each such repo.
 */
export function runListSummary(r: RunListResult): string {
  if (!r.entries.length) return RUN_LIST_EMPTY;
  const line = (e: EntryResult, n: number) =>
    e.folder
      ? [`  ${n + 1}. ${e.label}: skipped: ${e.why}`, ...fileList(e.folder.files).map((l) => `       ${l}`)]
      : [`  ${n + 1}. ${e.label}: ${outcomeText(e)}${e.continued ? `, ${CONTINUED}` : ''}${e.why ? ` (${e.why.replace(/\.$/, '')})` : ''}`, ...(e.left ?? []).map((l) => `       ${l}`)];
  const fix = whatToDo(r);
  // BL-65: what the run did about a cut-off run, under the heading.
  return [r.started || !r.folders?.length ? 'Run list' : 'Run list: Nothing started.', ...(r.cutOff ? [r.cutOff] : []), ...r.entries.flatMap(line), ...(fix ? [fix] : [])].join('\n');
}

/** --dry-run of the run list: each entry and what would happen to it, as main is now. Starts nothing. */
export function dryRunList(config: RunnerConfig, list: RunList, log: (line: string) => void, self = ROOT): void {
  const given = configRepos(config);
  if (list.bad.length) log(`These lines of ${RUN_LIST} can't be read, so they are left out: ${list.bad.join(' | ')}`);
  if (!list.entries.length) return log(RUN_LIST_EMPTY);
  // BL-64: a real run skips only these repos' entries.
  const folders = listProblems(list.entries, given, self);
  for (const p of folders) {
    log(`A real run would skip it: ${p.text}`);
    for (const l of fileList(p.files)) log(`  ${l}`);
  }
  const lists = readAll(given);
  const data = siteData(lists);
  list.entries.forEach((e, n) => {
    const head = `${n + 1}. ${entryLabel(e.repo, e.letter, e.ids)}`;
    const r = given.find((x) => x.repo.toLowerCase() === e.repo.toLowerCase());
    if (e.repo.toLowerCase() === SELF_REPO || (r && isSelf(r, self))) return log(`${head}: refused: ${SELF_REFUSAL}`);
    const f = folders.find((x) => x.repo.toLowerCase() === e.repo.toLowerCase());
    if (f) return log(`${head}: would be skipped: ${f.repo}: ${NOT_READY[f.state]}${looksAgain(f) ? ' (and looked at again at the end of the run)' : ''}`);
    if (!r || !lists.has(r.repo)) return log(`${head}: can't be read here (no folder in the config, or git fetch failed).`);
    const v = runEntryView(data, { ...e, repo: r.repo });
    if (v.state === 'built') return log(`${head}: skipped: already built${v.version ? ` (v${v.version})` : ''}.`);
    if (v.state !== 'ready') return log(`${head}: skipped: ${v.why}`);
    log(`${head}: would be built (${v.ids.join(', ')}). It would be told: ${runnerText(v.says!, v.ids)}`);
  });
}

/** --all --dry-run: each repo's next batch (repos in the site's order) and the text its session would get, or why a real run would stop there. Starts nothing. */
export function dryRun(config: RunnerConfig, log: (line: string) => void, self = ROOT): void {
  const given = configRepos(config);
  const lists = readAll(given);
  const order = siteOrder(given.map((r) => r.repo), lists);
  const repos = order.flatMap((name) => given.filter((r) => r.repo === name));
  for (const r of repos) {
    if (isSelf(r, self)) {
      log(`${r.repo}: refused: ${SELF_REFUSAL}`);
      continue;
    }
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
  // BL-66: stream-json (it needs --verbose with --print): one line per step, so the runner sees the session is alive.
  return ['--print', '--output-format', 'stream-json', '--verbose', '--permission-mode', permissionMode, '--permission-prompts', 'none', ...modelArgs(choice), prompt];
}

/** BL-54: --model / --effort, only when the config sets them (checked with `claude --help`, Claude Code 2.1.347). */
export const modelArgs = (c: Pick<RunnerConfig, 'model' | 'effort'>) => [...(c.model ? ['--model', c.model.trim()] : []), ...(c.effort ? ['--effort', c.effort.trim().toLowerCase()] : [])];

/** Runs the configured claude program with these arguments in this folder. */
export type ExecClaude = (args: string[], cwd: string, timeoutMs: number, onOutput?: () => void, stop?: AbortSignal) => Promise<SessionResult>;

/** BL-66: at most this much of a session's output is kept (its end, where the answer is): a stream can be long. */
export const KEEP_OUTPUT = 4 * 1024 * 1024;

/** BL-78: stops a session and what it started (a check standing in line would go on without it). */
function stopTree(child: ChildProcess) {
  try {
    if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    else child.kill();
  } catch {
    child.kill(); // it ended already
  }
}

export function claudeExec(config: RunnerConfig): ExecClaude {
  const [program, ...pre] = Array.isArray(config.claude) ? config.claude : [config.claude ?? findClaude()];
  return (args, cwd, timeoutMs, onOutput, stop) =>
    new Promise((done, fail) => {
      const child = spawn(program!, [...pre, ...args], { cwd, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, [RUNNER_ENV]: '1' } }); // BL-77: its full check goes first
      let stdout = '';
      let stderr = '';
      let timedOut = false;
      child.stdout.on('data', (d) => {
        stdout += d;
        if (stdout.length > KEEP_OUTPUT) stdout = stdout.slice(-KEEP_OUTPUT);
        onOutput?.();
      });
      child.stderr.on('data', (d) => {
        stderr += d;
        if (stderr.length > KEEP_OUTPUT) stderr = stderr.slice(-KEEP_OUTPUT);
        onOutput?.();
      });
      const end = () => {
        timedOut = true;
        stopTree(child);
      };
      const timer = setTimeout(end, timeoutMs);
      stop?.addEventListener('abort', end, { once: true });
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
  return (folder, prompt, timeoutMs, onStep, stop) => exec(claudeArgs(prompt, config.permissionMode, config), folder, timeoutMs, onStep, stop);
}

// ---- the command ----

async function main() {
  const args = process.argv.slice(2);
  const root = resolve(import.meta.dirname, '..');
  const configPath = args.find((a) => !a.startsWith('--')) ?? join(root, CONFIG_FILE);
  // --run-list=<folder>: read RUN_LIST.md from that clone's GitHub instead of this one's (the tests use it).
  const listFrom = args.find((a) => a.startsWith('--run-list='))?.slice('--run-list='.length) || root;
  // BL-59: --install-button / --remove-button set up or take out the site's Start button, then save the check (so the
  // site knows), like --check.
  const install = args.includes('--install-button');
  const remove = args.includes('--remove-button');
  if (install || remove) console.log(install ? installButton() : removeButton());
  if (!existsSync(configPath)) {
    if (install || remove) return console.log(`BacklogKit learns this from the runner's check, which needs ${CONFIG_FILE}. Make it (copy build-runner.example.json), then run scripts\\build-runner.cmd --check.`);
    console.error(`No config at ${configPath}.\nCopy build-runner.example.json to ${CONFIG_FILE} and put your repo folders in it.`);
    process.exit(1);
  }
  const config = readConfig(readFileSync(configPath, 'utf8'));
  if (args.includes('--parallel')) config.parallel = true;

  // BL-59: one run at a time on this PC, whether started by a double-click or the Start button.
  const lockFile = process.env.BACKLOGKIT_RUN_LOCK || join(resolve(root, git(root, ['rev-parse', '--git-dir'])), 'backlogkit-run.lock');
  const held = runLock(lockFile);
  if ('busy' in held) {
    console.log(`${RUN_GOING} Nothing was started. Wait for it to finish (its window shows when).`);
    return;
  }
  process.on('exit', held.release);

  const logDir = join(root, 'build-runner-logs');
  mkdirSync(logDir, { recursive: true });
  const logFile = join(logDir, `run-${new Date().toISOString().replace(/[:.]/g, '-')}.log`);
  const log = (line: string) => {
    const l = `[${new Date().toLocaleTimeString()}] ${line}`;
    console.log(l);
    appendFileSync(logFile, `${l}\n`);
  };
  log(`Build runner started. Log: ${logFile}`);
  // BL-66: the window's title (taskbar) says what the runner is doing. cmd.exe puts its own title back when node ends,
  // so the last word ("finished" / "stopped") is also left in a file that build-runner.cmd reads into the title.
  const endFile = join(dirname(lockFile), END_FILE);
  const title = (t: string) => {
    process.title = t;
    const end = /^Runner: (finished|stopped)$/.exec(t)?.[1];
    if (end)
      try {
        writeFileSync(endFile, end);
      } catch {
        /* the window keeps cmd's title */
      }
  };
  title('Runner: starting');

  const all = args.includes('--all');
  // BL-58: --check only checks the PC (folders, model) and saves the check to GitHub. It starts no build session.
  const checkOnly = args.includes('--check') || install || remove;
  // BL-55: without --all the run list decides everything; an empty or unreadable list ends at once (after the check).
  const list = readRunList(listFrom);
  if (!list && !all && !checkOnly) {
    log(RUN_LIST_UNREAD);
    process.exit(1);
  }
  const empty = !all && !!list && !list.entries.length;
  if (empty && list!.bad.length) log(`These lines of ${RUN_LIST} can't be read, so they are left out: ${list!.bad.join(' | ')}`);

  // BL-62: BacklogKit's Run list box shows the run from RUNNER_STATUS.md, saved at four moments (start, a batch starts, a batch ends, the end).
  const status = (text: string) => void saveFile(listFrom, RUNNER_STATUS, text, log, { what: 'the run status', message: 'Runner status (build runner on the PC)', shows: 'BacklogKit shows it in the Run list box.' });
  // BL-65: before anything else, a run of the run list that finds the last run still "running" (this run holds
  // the run lock, so no run is alive here): that run was cut off. Its status is saved as "cut off" first.
  let cutOff: CutOff | null = null;
  if (!all && !checkOnly && !args.includes('--dry-run') && list?.entries.length) {
    const found = findCutOff(gitShow(listFrom, RUNNER_STATUS, STATE_BRANCH));
    if (found) {
      cutOff = found.cut;
      log(cutOffSaid(found.cut));
      status(runnerStatusText(found.status));
    }
  }
  const cutEntry = cutOff?.entry ?? null;
  const resume = cutEntry && list?.entries.some((e) => runEntryKey(e) === runEntryKey(cutEntry)) ? cutEntry.repo : null;

  // BL-54: the model check (a run that would build nothing skips it). BL-58: then the PC check is saved, every time.
  const exec = (empty && !checkOnly) || install || remove ? null : claudeExec(config);
  const modelOk = exec ? await prepare(config, exec, log) : null;
  const check = pcCheck(config, list?.entries ?? null, checkModelPart(config, modelOk), undefined, undefined, undefined, resume);
  for (const l of checkLines(check)) log(l);
  saveCheck(listFrom, runnerCheckText(check), log);
  if (checkOnly) return log('Check done. No session was started.');
  if (empty) return log(RUN_LIST_EMPTY);
  if (!modelOk || !exec) process.exit(1);
  if (args.includes('--dry-run')) return all ? dryRun(config, log) : dryRunList(config, list!, log);

  if (!all && list) {
    const res = await runList({ config, runClaude: claudeRunner(config, log, exec), log, list, status, cutOff, title });
    // BL-64: the run list last, so its last line is what to do for each skipped repo.
    log(`Finished.\n\nSummary\n${modelSummary([res])}\n${runListSummary(res)}`);
    return;
  }
  const sums = await runAll({ config, runClaude: claudeRunner(config, log, exec), log, title });
  title(sums.some((s) => s.limit) ? 'Runner: stopped' : 'Runner: finished');
  log(`Finished.\n\nSummary\n${summaryText(sums)}\n${modelSummary(sums)}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  main().catch((e) => {
    console.error(String((e as Error)?.message ?? e));
    process.exit(1);
  });
