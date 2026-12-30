// Batches (BL-25, BL-26): one Claude Code chat builds one batch (each repo's CLAUDE.md, "Batches").
//   - Only "## Ready" items have a batch. Items with the same `**Batch:** <letter>` are one batch; a Ready item with
//     no letter is a batch of its own.
//   - The top batch is the batch of the first Ready item a chat builds: not blocked, or ready to go again (BL-31:
//     everything its Blocked line names has shipped, so the chat unblocks it and builds it).
//   - Other blocked items keep their letter but are skipped.
// Pure functions; the page is in App.tsx (SessionsToRun, the "Will be built next" lane). The site only shows batches:
// it never writes a letter.
import type { Data, Estimate, Project } from './types';
import { sortProjects, type SortKey } from './sort';
import { BUILT_WHY, asksOwner, blockedIds, codeIndex, stuckCardId, waitRef, waitsFor, type CodeIndex } from './waits';
import { estimateTotal, formatDuration } from '../lib/lists.mjs';
import { batchProblems, ordinal, type BatchProblem } from '../lib/moves.mjs';

/** What a batch needs of an item. */
export interface BatchMember {
  key: string;
  id: string | null;
  batch: string | null;
  blocked: boolean;
  /** BL-31: blocked, but everything its Blocked line names has shipped ("Ready to go again"): a chat unblocks and builds it. */
  readyAgain?: boolean;
}

/** BL-31: an item a chat builds: not blocked, or ready to go again. */
export const builds = (i: BatchMember) => !i.blocked || !!i.readyAgain;

export interface Batch<T extends BatchMember = BatchMember> {
  /** "batch:A", or "item:<item key>" for an item with no letter. */
  key: string;
  letter: string | null;
  /** Every item of the batch, in file order (blocked ones too). */
  items: T[];
  /** The items a chat will build: the ones that are not blocked, or are ready to go again (BL-31). */
  open: T[];
  /** The batch "Build the backlog." builds. */
  top: boolean;
  /** What to type in a new Claude Code chat in that repo: the button's short label. */
  message: string;
  /** BL-84: the first part of `copy`: the message, and the batch and IDs the site expects (what the runner's own message starts with). */
  says: string;
  /** BL-36: what the button copies: the message, the batch and IDs the site expects, and "stop if you read others". */
  copy: string;
}

export const BATCH_HELP = 'A batch is what one Claude Code chat builds. Open a new chat for each batch.';
export const batchKeyOf = (i: BatchMember) => (i.batch ? `batch:${i.batch}` : `item:${i.key}`);

/** "Build the backlog." for the top batch, else "Build Batch B.", else (no letter) "Build BL-7.". */
export function batchMessage(letter: string | null, firstId: string | null, top: boolean): string {
  if (top) return 'Build the backlog.';
  if (letter) return `Build Batch ${letter}.`;
  return `Build ${firstId ?? 'this item'}.`;
}

/** The IDs (else titles) a chat will build, as the copied text names them. */
const idList = (items: { id: string | null; title?: string }[]) => items.map((i) => i.id ?? `“${i.title ?? 'an item with no ID'}”`).join(', ');

/**
 * BL-36: the text a batch's button copies. It names the batch and the items the site expects, so a Claude Code chat
 * that reads something else on main stops before building (the site and CLAUDE.md each work out the top batch).
 *   top, lettered:  "Build the backlog. BacklogKit says the top batch is Batch A: GT-14, GT-21. If you read …"
 *   top, no letter: "Build the backlog. BacklogKit says the next item is BD-1 (no batch). If you read …"
 *   other batches:  "Build Batch C. BacklogKit says Batch C is GT-6, GT-9. If you read …"
 */
export function batchCopy(letter: string | null, open: { id: string | null; title?: string }[], top: boolean, firstId: string | null): string {
  return `${batchSays(letter, open, top, firstId)} If you read ${top ? 'a different top batch or ' : ''}different items on main, build nothing and tell me the difference.`;
}

/** BL-84: "Build Batch C. BacklogKit says Batch C is GT-6, GT-9.": batchCopy without what to do about a difference. */
export function batchSays(letter: string | null, open: { id: string | null; title?: string }[], top: boolean, firstId: string | null): string {
  const message = batchMessage(letter, firstId, top);
  const ids = idList(open) || 'nothing it can build now';
  if (top) {
    const says = letter ? `the top batch is Batch ${letter}: ${ids}` : `the next item is ${ids} (no batch)`;
    return `${message} BacklogKit says ${says}.`;
  }
  const says = letter ? `Batch ${letter} is ${ids}` : `${ids} is built alone (no batch)`;
  return `${message} BacklogKit says ${says}.`;
}

/** A project's Ready items (in file order) → its batches, in the order their first item appears. */
export function batchesOf<T extends BatchMember & { title?: string }>(ready: T[]): Batch<T>[] {
  const by = new Map<string, T[]>();
  for (const i of ready) {
    const k = batchKeyOf(i);
    by.set(k, [...(by.get(k) ?? []), i]);
  }
  const firstOpen = ready.find(builds);
  const topKey = firstOpen ? batchKeyOf(firstOpen) : null;
  return [...by].map(([key, items]) => {
    const letter = items[0]!.batch;
    const top = key === topKey;
    const open = items.filter(builds);
    return { key, letter, items, open, top, message: batchMessage(letter, items[0]!.id, top), says: batchSays(letter, open, top, items[0]!.id), copy: batchCopy(letter, open, top, items[0]!.id) };
  });
}

// ---- BL-86: one message that builds every waiting batch of a repo, one after another ----

export const CHAIN_LABEL = 'Copy: build every batch';
/** The button's hover: what is true first, then what the message does. */
export const CHAIN_HELP =
  'A Claude Code chat cannot open another chat. It can start a helper that has its own clean memory, and that is what a new chat is for. This message makes the chat a foreman: it builds nothing itself. It starts one helper for each batch, one after another, and stops at the first batch that goes wrong.';

/** "Batch A: GT-14, GT-21", or "BD-9 (in no batch, built by itself)". */
const chainPart = (b: Batch<BatchMember & { title?: string }>) => (b.letter ? `Batch ${b.letter}: ${idList(b.open)}` : `${idList(b.open)} (in no batch, built by itself)`);

/**
 * BL-86: the message that builds every waiting batch of a repo, each in a fresh sub-agent. It names each batch and its
 * IDs (the BL-36 rule); stuck items are left out, and named as left out. null = fewer than two batches wait.
 */
export function chainCopy(batches: Batch<BatchMember & { title?: string }>[]): string | null {
  const waiting = batches.filter((b) => b.open.length);
  if (waiting.length < 2) return null;
  const stuck = batches.flatMap((b) => {
    const left = b.items.filter((i) => !builds(i));
    return left.length ? [`${idList(left)}${b.letter ? ` (Batch ${b.letter})` : ''}`] : [];
  });
  return [
    `Build these batches one after another: ${waiting.map(chainPart).join('. ')}.`,
    stuck.length && `Left out because they are stuck: ${stuck.join(', ')}.`,
    "For each one start a fresh sub-agent that builds exactly that batch by this repo's rules (its own full check, one push, its report) and wait for it. Build nothing yourself. After each one, read its report. Stop the chain at the first batch that was stopped, failed its check or built nothing, and tell me which and why. If main shows different batches or items than these, build nothing and tell me the difference.",
  ].filter(Boolean).join(' ');
}

/** How many chats are left: batches with at least one item that is not blocked. */
export const sessionsLeft = (batches: Batch[]) => batches.filter((b) => b.open.length).length;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A batch heading's name: "Batch A · 2 items", or "Not in a batch yet · gets its own session". */
export const batchName = (b: Pick<Batch, 'letter' | 'open'>) => (b.letter ? `Batch ${b.letter} · ${plural(b.open.length, 'item')}` : 'Not in a batch yet · gets its own session');
/** BL-43: the line under a "Not in a batch yet" heading. */
export const NO_BATCH_NOTE = 'Nobody picked a batch for this one. Pick one with the button on the right, or leave it and it is built by itself.';
/** A project's heading in "Will be built next": "5 items · 3 sessions". */
export const projectBatchLine = (batches: Batch[]) => `${plural(batches.reduce((n, b) => n + b.open.length, 0), 'item')} · ${plural(sessionsLeft(batches), 'session')}`;

/** A project's Ready items as batch members (file order). With the code index, items ready to go again are marked (BL-31). */
export function readyMembers(p: Project, index?: CodeIndex): (BatchMember & { short: string | null; title: string; estimate: Estimate | null; blockedText: string | null })[] {
  return p.planned
    .filter((s) => s.kind === 'ready')
    .flatMap((s) => s.items)
    .map((i, n) => ({ key: `${p.repo}:ready:${n}`, id: i.id, batch: i.batch ?? null, blocked: i.blocked, readyAgain: !!index && i.blocked && !!waitsFor(i.blockedNote?.text, i.id, p.repo, index)?.ready, short: i.short, title: i.title, estimate: i.estimate, blockedText: i.blockedNote?.text ?? null }));
}

// ---- BL-26: "Sessions to run" ----

export interface SessionItem {
  id: string | null;
  text: string;
}
export interface SessionRow {
  /** Where the "Started" tick is kept: "<repo>:<letter>" or "<repo>:<first ID>". */
  key: string;
  repo: string;
  letter: string | null;
  /** "Batch A", or "Not in a batch yet · <ID>". */
  label: string;
  items: SessionItem[];
  /** Blocked items of this batch that the chat will skip. */
  skips: string[];
  message: string;
  /** BL-36: what its button copies (see batchCopy). */
  copy: string;
  /** "about 40 min" when every item has a readable estimate; else null. */
  time: string | null;
  /** "gauntlet GT-14": items anywhere that can be built once this batch is built. */
  unblocks: string[];
  /** The IDs in the batch (for clearing a "Started" tick when they are all gone). */
  ids: string[];
  /** BL-29: too big for one chat, or in two places in the file; undefined when fine. */
  problem?: BatchProblem;
  /** BL-42: one plain line on why the row is here. */
  why: string;
}
export interface WaitingProject {
  repo: string;
  reasons: { id: string | null; text: string; stuckCard: string | null }[];
}
export interface SessionsPlan {
  rows: SessionRow[];
  waiting: WaitingProject[];
}

/** "about 40 min" from the build estimates; null unless every item has a readable one. */
export function aboutTime(items: { estimate: Estimate | null }[]): string | null {
  if (!items.length || items.some((i) => !i.estimate?.ok)) return null;
  return formatDuration(estimateTotal(items).build)!.replace('~', 'about ');
}

/** Where an ID is planned, with its batch letter when it is in a Ready section. */
function plannedAt(data: Data, id: string, prefer: string): { repo: string; section: 'ready' | 'held'; batch: string | null } | null {
  const found: { repo: string; section: 'ready' | 'held'; batch: string | null }[] = [];
  for (const p of data.projects)
    for (const s of p.planned)
      if (s.kind !== 'other') for (const i of s.items) if (i.id === id) found.push({ repo: p.repo, section: s.kind, batch: s.kind === 'ready' ? (i.batch ?? null) : null });
  return found.find((f) => f.repo === prefer) ?? found[0] ?? null;
}

/** One plain sentence on why a blocked Ready item waits, and what to do about it. */
export function waitReason(data: Data, index: CodeIndex, repo: string, item: { id: string | null; blockedText: string | null }): { text: string; stuckCard: string | null } {
  const card = item.id ? stuckCardId(repo, item.id) : null;
  const ids = blockedIds(item.blockedText, item.id);
  if (asksOwner(item.blockedText) || !ids.length) return { text: 'needs your answer', stuckCard: card };
  const refs = ids.map((id) => waitRef(id, repo, index));
  const open = refs.filter((r) => r.state !== 'shipped');
  if (!open.length) return { text: 'everything it waited for is built: press Unstick', stuckCard: card };
  const parts = open.map((r) => {
    if (r.state === 'planned') {
      const at = plannedAt(data, r.id, r.repo ?? repo);
      if (at?.section === 'held') return `waits for ${at.repo} ${r.id} → give it your OK first`;
      if (at) return `waits for ${at.repo} ${r.id} → run ${at.repo} ${at.batch ? `Batch ${at.batch}` : r.id} first`;
    }
    if (r.state === 'idea') return `waits for ${r.id}, an idea that is not planned yet`;
    return `waits for ${r.id}, which is in no project`;
  });
  return { text: parts.join('; '), stuckCard: null };
}

/** BL-26: the chats to open next (one row per project's top batch) and the projects whose Ready items are all stuck. */
export function sessionsPlan(data: Data, sort: SortKey, selected: string[] = []): SessionsPlan {
  const index = codeIndex(data);
  const rows: SessionRow[] = [];
  const waiting: WaitingProject[] = [];
  const projects = sortProjects(data.projects, sort).filter((p) => !selected.length || selected.includes(p.repo));
  // Every blocked planned item anywhere, for "Unblocks".
  const stuck = data.projects.flatMap((p) => p.planned.filter((s) => s.kind !== 'other').flatMap((s) => s.items.filter((i) => i.blocked).map((i) => ({ repo: p.repo, i }))));
  for (const p of projects) {
    const ready = readyMembers(p, index);
    const top = batchesOf(ready).find((b) => b.top);
    if (ready.length && !top) waiting.push({ repo: p.repo, reasons: ready.map((i) => ({ id: i.id, ...waitReason(data, index, p.repo, i) })) });
    if (top) rows.push(topRow(p, ready, top, stuck, index));
    rows.push(...heldReadyRows(p, index));
  }
  return { rows, waiting };
}

type ReadyMember = ReturnType<typeof readyMembers>[number];
type StuckItem = { repo: string; i: Project['planned'][number]['items'][number] };

/** The row of a project's top batch. */
function topRow(p: Project, ready: ReadyMember[], top: Batch<ReadyMember>, stuck: StuckItem[], index: CodeIndex): SessionRow {
  {
    const ids = top.open.map((i) => i.id).filter((x): x is string => !!x);
    const inBatch = new Set(ids);
    const unblocks = stuck
      .filter(({ i }) => !(i.id && inBatch.has(i.id)) && !asksOwner(i.blockedNote?.text))
      .filter(({ i }) => {
        const named = blockedIds(i.blockedNote?.text, i.id);
        return named.some((x) => inBatch.has(x)) && named.every((x) => inBatch.has(x) || (index.get(x)?.built.length ?? 0) > 0);
      })
      .map(({ repo, i }) => `${repo} ${i.id ?? i.title}`);
    return {
      key: `${p.repo}:${top.letter ?? top.items[0]!.id ?? top.items[0]!.key}`,
      repo: p.repo,
      letter: top.letter,
      label: top.letter ? `Batch ${top.letter}` : `Not in a batch yet · ${top.items[0]!.id ?? top.items[0]!.title}`,
      items: top.open.map((i) => ({ id: i.id, text: i.short ?? i.title })),
      skips: top.items.filter((i) => !builds(i)).map((i) => i.id ?? i.title),
      message: top.message,
      copy: top.copy,
      time: aboutTime(top.open),
      unblocks,
      ids: top.items.map((i) => i.id).filter((x): x is string => !!x),
      ...(top.letter && batchProblems(ready).has(top.letter) ? { problem: batchProblems(ready).get(top.letter) } : {}),
      why: 'First in this project’s plan',
    };
  }
}

/**
 * BL-42: a "## Held" item whose Blocked line asks nothing and names only items that have shipped. It needs no answer:
 * one chat builds it alone ("build BT-46"). Each one is its own row, right after its project's batch row.
 */
export function heldReadyRows(p: Project, index: CodeIndex): SessionRow[] {
  const rows: SessionRow[] = [];
  for (const i of p.planned.filter((s) => s.kind === 'held').flatMap((s) => s.items)) {
    const waits = i.id && i.blocked ? waitsFor(i.blockedNote?.text, i.id, p.repo, index) : null;
    if (!i.id || !waits?.ready) continue;
    const built = waits.refs.map((r) => `${r.repo} ${r.id}`).join(', ');
    rows.push({
      key: `${p.repo}:${i.id}`,
      repo: p.repo,
      letter: null,
      label: `${i.id} alone`,
      items: [{ id: i.id, text: i.short ?? i.title }],
      skips: [],
      message: `Build ${i.id}.`,
      copy: `Build ${i.id}. BacklogKit says ${i.id} waited only for ${built}, and that is built now. If you read something else on main, build nothing and tell me the difference.`,
      time: aboutTime([i]),
      unblocks: [],
      ids: [i.id],
      why: `${BUILT_WHY}: ${built}`,
    });
  }
  return rows;
}

// ---- BL-26: the "Started" tick, kept in this browser only ----

export const STARTED_STORAGE_KEY = 'backlogkit.sessions.started';
export interface StartedTick {
  at: string;
  repo: string;
  ids: string[];
}
export type Started = Record<string, StartedTick>;

/** Drops ticks whose batch is gone: none of its IDs is in that repo's plan any more. */
export function pruneStarted(started: Started, data: Data): Started {
  const out: Started = {};
  for (const [k, t] of Object.entries(started)) {
    const p = data.projects.find((x) => x.repo === t.repo);
    const planned = new Set(p?.planned.flatMap((s) => s.items.map((i) => i.id)) ?? []);
    if (t.ids.some((id) => planned.has(id))) out[k] = t;
  }
  return out;
}

export function loadStarted(): Started {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(STARTED_STORAGE_KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Started) : {};
  } catch {
    return {};
  }
}

export function saveStarted(s: Started) {
  try {
    localStorage.setItem(STARTED_STORAGE_KEY, JSON.stringify(s));
  } catch {
    // storage blocked: the tick lasts until the page is reloaded
  }
}

/** "Started 22:40" today; "Started 4 Dec, 22:40" on another day. */
export function startedText(at: string, now: Date = new Date()): string {
  const d = new Date(at);
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const sameDay = d.toDateString() === now.toDateString();
  return `Started ${sameDay ? time : `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${time}`}`;
}

// ---- BL-27: the batches an item can be moved to ----

export interface BatchChoice {
  letter: string;
  items: { id: string | null; title: string }[];
}

/** A project's lettered batches under Ready (blocked items too), in file order, for the batch menu. */
export function batchChoices(p: Project | undefined): BatchChoice[] {
  if (!p) return [];
  return batchesOf(readyMembers(p))
    .filter((b) => b.letter)
    .map((b) => ({ letter: b.letter!, items: b.items.map((i) => ({ id: i.id, title: i.title })) }));
}

// ---- BL-28: the order batches run in ----

/**
 * Each batch's place in the order the chats run: the batches a chat would build (with an item that is not blocked),
 * in file order. → key → "Next session", "2nd", "3rd"...; batches whose items are all blocked get none.
 */
export function batchPlaces(batches: Batch[]): Map<string, string> {
  const out = new Map<string, string>();
  batches.filter((b) => b.open.length).forEach((b, n) => out.set(b.key, n === 0 ? 'Next session' : ordinal(n + 1)));
  return out;
}
/** What the server needs to name a batch: its letter, or the ID of its only item. */
export const batchRef = (b: Batch): string | null => b.letter ?? b.items[0]?.id ?? null;

// ---- BL-30: "Last sessions": what each project's last Claude Code chat reported (REPORTS.md) ----

/** How far back "Last sessions" looks: today and the 6 days before. */
export const REPORT_DAYS = 7;

export interface SessionReport {
  key: string;
  repo: string;
  date: string;
  /** "Batch A" when the heading names it, else null. */
  batch: string | null;
  /** The IDs in the heading, each with whether it has shipped (then it links to its card). */
  ids: { id: string; built: boolean }[];
  /** IDs in the heading that are still in that project's plan: left over, or stuck. */
  still: string[];
  first: string | null;
  heading: string;
  text: string;
}

const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** BL-35: a report heading with no batch or IDs, at most `max` characters, cut at a word ("…" when cut). */
export function shortHeading(text: string, max = 60): string {
  const t = text.trim().replace(/\s+/g, ' ');
  if (t.length <= max) return t;
  const room = max - 1; // the "…" is one of the characters
  const cut = t.slice(0, room);
  const at = /\s/.test(t[room] ?? '') ? room : cut.lastIndexOf(' '); // a word that ends exactly at the limit is kept whole
  return `${(at > 0 ? cut.slice(0, at) : cut).replace(/[\s,;:—–-]+$/, '')}…`;
}

/** BL-30: the newest report of each project from the last 7 days, newest first (same day: in project order). */
export function lastSessions(data: Data, sort: SortKey, selected: string[] = [], now: Date = new Date()): SessionReport[] {
  const from = dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (REPORT_DAYS - 1)));
  const out: SessionReport[] = [];
  for (const p of sortProjects(data.projects, sort).filter((x) => !selected.length || selected.includes(x.repo))) {
    const r = (p.reports ?? [])[0];
    if (!r || r.date < from) continue;
    const planned = new Set(p.planned.flatMap((s) => s.items.map((i) => i.id)));
    const built = new Set(p.built.flatMap((d) => d.items.map((i) => i.id)));
    out.push({
      key: `${p.repo}:${r.date}:${r.heading}`,
      repo: p.repo,
      date: r.date,
      batch: r.batch,
      ids: r.ids.map((id) => ({ id, built: built.has(id) })),
      still: r.ids.filter((id) => planned.has(id)),
      first: r.first,
      heading: r.heading,
      text: r.text,
    });
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}
