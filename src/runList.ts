// BL-55: the run list. The owner picks batches in "Will be built next"; RUN_LIST.md (lib/run-list.mjs) keeps them in
// order; the build runner (scripts/build-runner.ts) builds exactly those. The runner has no plan of its own: what each
// entry is (ready, built, stuck, gone) and what its session is told come from this file's code, the same code the page
// uses. Pure functions; the box is RunListBox.tsx.
import type { Data, Project } from './types';
import { batchesOf, builds, readyMembers, waitReason, type Batch } from './batches';
import { sortProjects, type SortKey } from './sort';
import { asksOwner, blockedIds, codeIndex, type CodeIndex } from './waits';
import { runEntryKey, runListLine, type RunEntry } from '../lib/run-list.mjs';

export type { RunEntry } from '../lib/run-list.mjs';

/** This repo: the runner runs from it, so it never builds its batches. */
export const SELF_REPO = 'backlogkit';
export const SELF_REFUSAL = "Build backlogkit's own batches in a normal Claude Code chat: the runner can't rebuild itself while it runs.";
export const RUN_START = 'Start the runner on your PC: build-runner.cmd in the backlogkit folder.';
export const RUN_CANT_SEE = "This page can't see whether the runner is running.";
// BL-57: what a double-click would build right now, from the same entry views the box shows (and the runner uses).
export const RUN_NOW_EMPTY = 'If you start the runner now it builds nothing: the run list is empty.';
export const RUN_NOW_NONE = "If you start the runner now it builds nothing: every batch on the list is built or can't be built now.";
/** BL-57: what the site can't promise. BL-58: whether the PC is ready is the runner's check (pcCheck.ts). */
export const RUN_CANT_PROMISE = "A batch that does not ship stops that repo's later batches.";
export const NOT_ON_RUN_LIST = 'Not on the run list: the runner will not build it.';

type Member = ReturnType<typeof readyMembers>[number];
type ProjectBatch = Batch<Member>;

export type RunState = 'ready' | 'built' | 'blocked' | 'gone' | 'self';
export interface RunEntryView {
  entry: RunEntry;
  key: string;
  state: RunState;
  /** "gauntlet · Batch N · GT-60, GT-61" (ready: the IDs a session builds now). */
  label: string;
  /** Why it is not built: blocked, gone or self. null when ready or built. */
  why: string | null;
  /** built: the newest version among its items; else null. */
  version: string | null;
  /** ready: exactly what the site's copy button gives for this batch (BL-36). null otherwise. */
  copy: string | null;
  /** ready: the first part of `copy` (BL-84: the runner's own message starts with it). null otherwise. */
  says: string | null;
  /** ready: the batch's stuck items, which a session leaves out. */
  skips: string[];
  /** ready: the IDs a session builds now (its open items); else the entry's own IDs. */
  ids: string[];
}

const isSelf = (repo: string) => repo.toLowerCase() === SELF_REPO;
const findProject = (data: Data, repo: string) => data.projects.find((p) => p.repo.toLowerCase() === repo.toLowerCase());

/** "1.10.0" > "1.9.3"; a version that is not three numbers counts as lowest. */
function newest(versions: string[]): string | null {
  const nums = (v: string) => v.split('.').map(Number);
  return (
    versions.reduce<string | null>((best, v) => {
      if (!/^\d+\.\d+\.\d+$/.test(v)) return best ?? v;
      if (!best || !/^\d+\.\d+\.\d+$/.test(best)) return v;
      const [a, b] = [nums(v), nums(best)];
      for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! > b[i]! ? v : best;
      return best;
    }, null) ?? null
  );
}

/** A project's batches, as "Will be built next" groups them. */
export const projectBatches = (p: Project, index: CodeIndex): ProjectBatch[] => batchesOf(readyMembers(p, index));

/** The batch an entry names: its letter, or (no letter) the batch of its one item. */
export function batchOfEntry(batches: ProjectBatch[], e: RunEntry): ProjectBatch | null {
  if (e.letter) return batches.find((b) => b.letter === e.letter) ?? null;
  return batches.find((b) => !b.letter && b.items[0]?.id === e.ids[0]) ?? null;
}

/** "gauntlet · Batch N · GT-60, GT-61", or "boardkit · BD-9". */
export const entryLabel = (repo: string, letter: string | null, ids: string[]) => [repo, letter && `Batch ${letter}`, ids.join(', ')].filter(Boolean).join(' · ');

/** "bettracker Batch H", or "boardkit BD-9": how the sentence names a batch. */
const shortName = (v: RunEntryView) => (v.entry.letter ? `${v.entry.repo} Batch ${v.entry.letter}` : `${v.entry.repo} ${v.ids[0] ?? v.entry.ids[0] ?? ''}`);

/**
 * BL-57: one sentence, what the runner would do if started now. The runner builds exactly the entries whose view is
 * "ready", in order, and skips every other one (built, blocked, gone, backlogkit's own), so this counts those.
 */
export function runNowSentence(views: RunEntryView[], later: ReadonlySet<string> = new Set()): string {
  if (!views.length) return RUN_NOW_EMPTY;
  // BL-61: a stuck line that a line above it unsticks is built too: the runner reads main again before each line.
  const ready = views.filter((v) => v.state === 'ready' || (v.state === 'blocked' && later.has(v.key)));
  if (!ready.length) return RUN_NOW_NONE;
  const skipped = views.length - ready.length;
  const n = ready.length;
  return `If you start the runner now it builds ${n} ${n === 1 ? 'batch' : 'batches'}, starting with ${shortName(ready[0]!)}.${skipped ? ` ${skipped} will be skipped.` : ''}`;
}

/** What an entry is now, from the lists on main. */
export function runEntryView(data: Data, entry: RunEntry, index: CodeIndex = codeIndex(data)): RunEntryView {
  const base = { entry, key: runEntryKey(entry), why: null, version: null, copy: null, says: null, skips: [], ids: entry.ids, label: entryLabel(entry.repo, entry.letter, entry.ids) };
  if (isSelf(entry.repo)) return { ...base, state: 'self', why: SELF_REFUSAL };
  const p = findProject(data, entry.repo);
  if (!p) return { ...base, state: 'gone', why: `backlogkit can't read the project ${entry.repo}.` };
  const built = new Map<string, string | null>();
  for (const d of p.built) for (const i of d.items) if (i.id && !built.has(i.id)) built.set(i.id, i.version);
  if (entry.ids.length && entry.ids.every((id) => built.has(id))) {
    const version = newest(entry.ids.map((id) => built.get(id)).filter((v): v is string => !!v));
    return { ...base, state: 'built', version };
  }
  const b = batchOfEntry(projectBatches(p, index), entry);
  if (!b) return { ...base, state: 'gone', why: 'It is not in “Will be built next” any more.' };
  const problem = addProblem(data, p.repo, b, index);
  if (problem) return { ...base, state: 'blocked', why: problem };
  const ids = b.open.map((i) => i.id!);
  return { ...base, state: 'ready', ids, copy: b.copy, says: b.says, skips: stuckIds(b), label: entryLabel(p.repo, b.letter, ids) };
}

/** BL-84: a batch's items a session leaves out because they are stuck. */
export const stuckIds = (b: ProjectBatch) => b.items.filter((i) => !builds(i)).map((i) => i.id).filter((i): i is string => !!i);

/** Why a batch can't go on the run list (or be built from it), in plain words; null = it can. */
export function addProblem(data: Data, repo: string, b: ProjectBatch, index: CodeIndex = codeIndex(data)): string | null {
  if (isSelf(repo)) return SELF_REFUSAL;
  if (!b.open.length) {
    const first = b.items[0]!;
    return `It is stuck: ${first.id ? `${first.id} ` : ''}${waitReason(data, index, repo, first).text}.`;
  }
  if (b.open.some((i) => !i.id)) return 'An item in it has no ID, so the runner could not check it was built. Give it an ID first.';
  return null;
}

/** The entry for a batch: its letter and the IDs a session builds now. */
export const entryOf = (repo: string, b: ProjectBatch): RunEntry => ({ repo, letter: b.letter, ids: b.letter ? b.open.map((i) => i.id!) : [b.items[0]!.id!] });

/**
 * Every batch "Will be built next" shows, top to bottom: projects in the page's order (the card sort), each project's
 * batches in file order, only batches a chat would build (with an item that is not stuck). The runner's --all uses
 * this too, so it follows the page.
 */
export function pageBatches(data: Data, sort: SortKey): { repo: string; batch: ProjectBatch }[] {
  const index = codeIndex(data);
  return sortProjects(data.projects, sort).flatMap((p) =>
    projectBatches(p, index)
      .filter((b) => b.open.length)
      .map((batch) => ({ repo: p.repo, batch })),
  );
}

/**
 * The list as it is saved: built entries leave it, ready ones take the IDs they have now. Every save goes through this,
 * so "built ✓" entries drop off the next time the list is saved.
 */
export function cleanList(data: Data, entries: RunEntry[]): RunEntry[] {
  const index = codeIndex(data);
  const seen = new Set<string>();
  const out: RunEntry[] = [];
  for (const e of entries) {
    const v = runEntryView(data, e, index);
    if (v.state === 'built' || seen.has(v.key)) continue;
    seen.add(v.key);
    out.push(v.state === 'ready' ? { ...e, ids: e.letter ? v.ids : e.ids } : e);
  }
  return out;
}

/** The lines a save sends (lib/run-list.mjs's format). */
export const runListLines = (entries: RunEntry[]) => entries.map(runListLine);

// ---- the changes the box makes (each one is a new whole list) ----

export const hasEntry = (list: RunEntry[], e: RunEntry) => list.some((x) => runEntryKey(x) === runEntryKey(e));
export const addEntry = (list: RunEntry[], e: RunEntry) => (hasEntry(list, e) ? list : [...list, e]);
export const removeEntry = (list: RunEntry[], key: string) => list.filter((x) => runEntryKey(x) !== key);
export function moveEntry(list: RunEntry[], key: string, by: -1 | 1): RunEntry[] {
  const at = list.findIndex((x) => runEntryKey(x) === key);
  const to = at + by;
  if (at < 0 || to < 0 || to >= list.length) return list;
  const out = [...list];
  [out[at], out[to]] = [out[to]!, out[at]!];
  return out;
}
/** "Add every batch that can be built": each one the page shows that can go on the list and is not on it yet, in page order. */
export function addAll(data: Data, list: RunEntry[], sort: SortKey): RunEntry[] {
  const index = codeIndex(data);
  let out = list;
  for (const { repo, batch } of pageBatches(data, sort)) if (!addProblem(data, repo, batch, index)) out = addEntry(out, entryOf(repo, batch));
  return out;
}

// ---- BL-81: one repo's lines at once ----

const sameRepo = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export interface RepoGroup<T> { repo: string; items: T[] }
/** Things grouped by repo, repos in the order they first appear. */
export function byRepo<T extends { entry: RunEntry }>(things: T[]): RepoGroup<T>[] {
  const out: RepoGroup<T>[] = [];
  for (const t of things) {
    const g = out.find((x) => sameRepo(x.repo, t.entry.repo));
    if (g) g.items.push(t);
    else out.push({ repo: t.entry.repo, items: [t] });
  }
  return out;
}

/** The list without these lines; the others keep their order. */
export const removeEntries = (list: RunEntry[], keys: ReadonlySet<string>) => list.filter((x) => !keys.has(runEntryKey(x)));
export const addEntries = (list: RunEntry[], entries: RunEntry[]) => entries.reduce(addEntry, list);

/**
 * The lines "Take off the 2 that can't be built" takes: built, gone from "Will be built next", or stopped in the
 * runner's last run and waiting for the owner (`stopped`). A stuck line stays: it is built as soon as what it waits for is there.
 */
export const cantBeBuilt = (views: RunEntryView[], stopped: ReadonlySet<string>) => views.filter((v) => v.state === 'built' || v.state === 'gone' || stopped.has(v.key));

const batchCount = (n: number) => `${n} ${n === 1 ? 'batch' : 'batches'}`;
/** "calendarkit: 11 batches taken off"; `stay` = lines the runner is building or has done in this run. */
export const repoOffSentence = (repo: string, n: number, stay = 0) =>
  `${repo}: ${batchCount(n)} taken off${stay ? `. ${stay} ${stay === 1 ? 'stays: the runner is on it or has done it' : 'stay: the runner is on them or has done them'} in this run` : ''}`;
export const cantOffSentence = (n: number) => `${batchCount(n)} that can't be built taken off`;

// ---- BL-61: what is left out of the list, and what the list will unlock ----

/** Moves the entry `key` to just below the entry `after` (the list is unchanged when either is missing). */
export function placeAfter(list: RunEntry[], key: string, after: string): RunEntry[] {
  const e = list.find((x) => runEntryKey(x) === key);
  if (!e || !list.some((x) => runEntryKey(x) === after)) return list;
  const rest = list.filter((x) => runEntryKey(x) !== key);
  const at = rest.findIndex((x) => runEntryKey(x) === after);
  return [...rest.slice(0, at + 1), e, ...rest.slice(at + 1)];
}

/** Puts `e` just below the entry `after` (at the bottom when `after` is not on the list); unchanged when `e` is on it. */
export function insertAfter(list: RunEntry[], e: RunEntry, after: string): RunEntry[] {
  if (hasEntry(list, e)) return list;
  const at = list.findIndex((x) => runEntryKey(x) === after);
  return at < 0 ? [...list, e] : [...list.slice(0, at + 1), e, ...list.slice(at + 1)];
}

export interface LeftOut {
  entry: RunEntry;
  key: string;
  /** "rotationkit · Batch K · RK-37, RK-38, RK-39", in the Run list's own wording. */
  label: string;
}

/**
 * BL-61 "Ready, not in the list": every batch the runner could build (an item that is not stuck, nothing that makes
 * the list refuse it) that is not a line of the Run list, in page order. `self` counts backlogkit's own batches left
 * out (the runner never builds them), for one quiet line.
 */
export function leftOut(data: Data, list: RunEntry[], sort: SortKey): { batches: LeftOut[]; self: number } {
  const index = codeIndex(data);
  const batches: LeftOut[] = [];
  let self = 0;
  for (const { repo, batch } of pageBatches(data, sort)) {
    const entry = entryOf(repo, batch);
    if (hasEntry(list, entry)) continue;
    if (isSelf(repo)) {
      self++;
      continue;
    }
    if (addProblem(data, repo, batch, index)) continue;
    batches.push({ entry, key: runEntryKey(entry), label: entryLabel(repo, batch.letter, entry.ids) });
  }
  return { batches, self };
}

export type UnstickWarn = 'before' | 'missing' | null;
export interface Unstick {
  repo: string;
  id: string;
  /** The IDs it waits for that a line of the list builds (the ones already built are left out). */
  waits: string[];
  /** The last line (1 = top) of the list that builds one of them: it is free after that line. */
  line: number;
  /** That line's entry key. */
  unlockerKey: string;
  unlockerLabel: string;
  /** "rotationkit Batch M", or "rotationkit RK-42" for an item with no batch: its own batch, as a sentence names it. */
  ownName: string;
  /** Its own batch's entry: the line on the list, or the one "Add" puts there. */
  ownEntry: RunEntry;
  ownKey: string;
  /** Its own batch's line on the list (1 = top); null when it is not on the list. */
  ownLine: number | null;
  /** before: its own batch is built before the thing it waits for; missing: its own batch is not on the list. */
  warn: UnstickWarn;
  /** "rotationkit RK-42 · waits for RK-37 · built by line 3 of this list". */
  text: string;
}

/**
 * BL-61 "Will come unstuck": every stuck Ready item whose Blocked line asks nothing ("?") and waits only for items that
 * are built or that a line of the list builds (at least one of them). more = the other stuck items that ask nothing:
 * they wait for something that is not on the list and not built.
 */
export function willUnstick(data: Data, list: RunEntry[], sort: SortKey): { items: Unstick[]; more: number } {
  const index = codeIndex(data);
  const views = list.map((e) => runEntryView(data, e, index));
  const lineOf = new Map<string, number>(); // ID → the line (0-based) that builds it
  views.forEach((v, n) => {
    if (v.state === 'ready') for (const id of v.ids) if (!lineOf.has(id)) lineOf.set(id, n);
  });
  const items: Unstick[] = [];
  let more = 0;
  for (const p of sortProjects(data.projects, sort)) {
    const members = readyMembers(p, index);
    const batches = batchesOf(members);
    for (const m of members) {
      if (!m.blocked || m.readyAgain || !m.id || asksOwner(m.blockedText)) continue;
      const ids = blockedIds(m.blockedText, m.id);
      const built = (id: string) => (index.get(id)?.built.length ?? 0) > 0;
      const inList = ids.filter((id) => !built(id) && lineOf.has(id));
      if (!ids.length || ids.some((id) => !built(id) && !lineOf.has(id)) || !inList.length) {
        more++;
        continue;
      }
      const at = Math.max(...inList.map((id) => lineOf.get(id)!));
      const b = batches.find((x) => x.items.includes(m))!;
      const ownEntry: RunEntry = b.open.length ? entryOf(p.repo, b) : { repo: p.repo, letter: b.letter, ids: b.letter ? b.items.map((i) => i.id).filter((i): i is string => !!i) : [m.id] };
      const ownAt = list.findIndex((e) => e.repo.toLowerCase() === p.repo.toLowerCase() && batchOfEntry(batches, e) === b);
      const warn: UnstickWarn = ownAt < 0 ? 'missing' : ownAt < at ? 'before' : null;
      items.push({
        repo: p.repo,
        id: m.id,
        waits: inList,
        line: at + 1,
        unlockerKey: views[at]!.key,
        unlockerLabel: views[at]!.label,
        ownName: b.letter ? `${p.repo} Batch ${b.letter}` : `${p.repo} ${m.id}`,
        ownEntry,
        ownKey: runEntryKey(ownEntry),
        ownLine: ownAt < 0 ? null : ownAt + 1,
        warn,
        text: `${p.repo} ${m.id} · waits for ${inList.join(', ')} · built by line ${at + 1} of this list`,
      });
    }
  }
  return { items, more };
}

/** "Batch K", or the item's ID for a batch with no letter: how a warning names the batch that unlocks it. */
export const unlockerName = (e: RunEntry) => (e.letter ? `Batch ${e.letter}` : (e.ids[0] ?? ''));
