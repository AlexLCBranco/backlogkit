// BL-55: the run list. The owner picks batches in "Will be built next"; RUN_LIST.md (lib/run-list.mjs) keeps them in
// order; the build runner (scripts/build-runner.ts) builds exactly those. The runner has no plan of its own: what each
// entry is (ready, built, stuck, gone) and what its session is told come from this file's code, the same code the page
// uses. Pure functions; the box is RunListBox.tsx.
import type { Data, Project } from './types';
import { batchesOf, readyMembers, waitReason, type Batch } from './batches';
import { sortProjects, type SortKey } from './sort';
import { codeIndex, type CodeIndex } from './waits';
import { runEntryKey, runListLine, type RunEntry } from '../lib/run-list.mjs';

export type { RunEntry } from '../lib/run-list.mjs';

/** This repo: the runner runs from it, so it never builds its batches. */
export const SELF_REPO = 'backlogkit';
export const SELF_REFUSAL = "Build backlogkit's own batches in a normal Claude Code chat: the runner can't rebuild itself while it runs.";
export const RUN_EMPTY = 'Nothing picked. The runner builds only what is on this list.';
export const RUN_START = 'Start the runner on your PC: build-runner.cmd in the backlogkit folder.';
export const RUN_CANT_SEE = "This page can't see whether the runner is running.";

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

/** What an entry is now, from the lists on main. */
export function runEntryView(data: Data, entry: RunEntry, index: CodeIndex = codeIndex(data)): RunEntryView {
  const base = { entry, key: runEntryKey(entry), why: null, version: null, copy: null, ids: entry.ids, label: entryLabel(entry.repo, entry.letter, entry.ids) };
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
  return { ...base, state: 'ready', ids, copy: b.copy, label: entryLabel(p.repo, b.letter, ids) };
}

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
