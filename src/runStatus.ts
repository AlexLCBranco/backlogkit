// BL-62: what the Run list box says about the build runner's run, from RUNNER_STATUS.md (the runner writes it at four
// moments: a run starts, a batch starts, a batch ends, the run ends). The page can't watch the PC: it always says
// "last report <time>", never "live", and a "running" report that is too old turns into "no word since". Pure functions.
import { ANSWERED, CONTINUED, LATE, leftBehind, leftSentence, toldIds, type LeftOutItem, type RunnerStatus, type StatusLine } from '../lib/runner-status.mjs';
import { runEntryKey, type RunEntry } from '../lib/run-list.mjs';
import type { Data } from './types';
import { builtSentence, LAST_WORDS, lastWords, stopSentence } from './runnerStop';

export type { RunnerStatus, StatusLine } from '../lib/runner-status.mjs';

/** How many minutes past the session time limit a "running" report may be before the box says "no word since". */
export const STALE_EXTRA_MINUTES = 10;
/** The page asks for news at most this often while the runner is running (one /api/projects request). */
export const POLL_MS = 60_000;
export const RUN_HIDDEN_KEY = 'backlogkit.run-hidden';
export const RUN_EDITS_LATER = 'The runner read this list when it started: changes here count from its next run.';

export type RunPhase = 'running' | 'stale' | 'ended' | 'cut off';

const hm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
/** "00:31" today, "yesterday 00:31", else "2026-12-14 00:31". */
export function when(isoTime: string, now = new Date()): string {
  const d = new Date(isoTime);
  if (sameDay(d, now)) return hm(d);
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  if (sameDay(d, y)) return `yesterday ${hm(d)}`;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${hm(d)}`;
}

/**
 * How old a "running" report may be before the box says "no word since". BL-66: a runner that saves every 10 min while
 * a batch builds: two missed saves plus 5 min (25 min). An old runner (no saves between): the session time limit + 10 min.
 */
export const staleMinutes = (s: Pick<RunnerStatus, 'timeoutMinutes' | 'saveEveryMinutes'>) =>
  s.saveEveryMinutes ? 2 * s.saveEveryMinutes + 5 : s.timeoutMinutes + STALE_EXTRA_MINUTES;

/** running: a recent "running" report; stale: "running" but older than staleMinutes; ended. */
export function runPhase(s: RunnerStatus, now = new Date()): RunPhase {
  if (s.state === 'ended') return 'ended';
  if (s.state === 'cut off') return 'cut off'; // BL-65
  const age = now.getTime() - new Date(s.updatedAt).getTime();
  return age > staleMinutes(s) * 60_000 ? 'stale' : 'running';
}

const minutesAgo = (iso: string, now: Date) => Math.max(0, Math.floor((now.getTime() - Date.parse(iso)) / 60_000));
/** "just now", "1 min ago", "4 min ago". */
const agoWords = (iso: string, now: Date) => {
  const m = minutesAgo(iso, now);
  return m < 1 ? 'just now' : `${m} min ago`;
};

/** BL-78: a batch being built: the minutes it was really built, and whether it stands in line for the PC's full check. */
export interface BuildClock {
  /** Minutes built so far, the time in line left out; null = no start time. */
  built: number | null;
  /** Minutes in line before now (finished waits). */
  waited: number;
  /** "waiting for the full check · gauntlet has it · 34 min in line", or null when it is building. */
  waiting: string | null;
}
export function buildClock(l: StatusLine, now = new Date()): BuildClock {
  const waited = l.waited ?? 0;
  const from = l.detail ? Date.parse(l.detail) : NaN;
  const until = l.waitingSince ? Math.min(Date.parse(l.waitingSince), now.getTime()) : now.getTime();
  const built = Number.isNaN(from) ? null : Math.max(0, Math.floor((until - from) / 60_000) - waited);
  const waiting = l.waitingSince ? ['waiting for the full check', l.waitingFor && `${l.waitingFor} has it`, `${minutesAgo(l.waitingSince, now)} min in line`].filter(Boolean).join(' · ') : null;
  return { built, waited, waiting };
}

/** BL-78: a full check that has run this long is named on the Runner page. */
export const LONG_CHECK_MINUTES = 30;
/** BL-78: "gauntlet's full check has been running 41 min.", as of the last report; null = none that long. */
export function longCheckSentence(s: RunnerStatus, now = new Date()): string | null {
  if (!s.fullCheck || runPhase(s, now) !== 'running') return null;
  const m = Math.floor((Date.parse(s.updatedAt) - Date.parse(s.fullCheck.since)) / 60_000);
  return m > LONG_CHECK_MINUTES ? `${s.fullCheck.repo}'s full check has been running ${m} min.` : null;
}
/** What to do about it (the page can't stop anything on the PC). */
export const longCheckNote = (s: RunnerStatus, now = new Date()) =>
  `That was at the last report (${when(s.updatedAt, now)}). Only one full check runs on the PC at a time, so the others wait for it. If ${s.fullCheck?.repo}'s chat on the PC looks stuck, close it: the next one in line then starts by itself.`;

/**
 * BL-66: "Building gauntlet · Batch R · 27 min so far · last sign of life 4 min ago." while a batch builds; null for a
 * runner that does not save between (an old status file) or when nothing is being built.
 */
export function lifeSentence(s: RunnerStatus, now = new Date()): string | null {
  if (s.state !== 'running' || !s.lastSignAt || !s.saveEveryMinutes) return null;
  const l = s.lines.find((x) => x.state === 'building');
  if (!l) return null;
  const c = buildClock(l, now);
  const name = l.entry.letter ? `${l.entry.repo} · Batch ${l.entry.letter}` : lineName(l.entry);
  if (c.waiting) return `${name} is ${c.waiting}${c.built === null ? '' : ` · built for ${c.built} min`}.`; // BL-78
  const so = c.built === null ? '' : ` · ${c.built} min so far`;
  return `Building ${name}${so} · last sign of life ${agoWords(s.lastSignAt, now)}.`;
}

/** BL-66: said right after lifeSentence: what "last sign of life" is, and that it is not live. BL-78: or what it waits for. */
export const lifeNote = (s: Pick<RunnerStatus, 'saveEveryMinutes'> & { lines?: StatusLine[] }) =>
  s.lines?.some((l) => l.state === 'building' && l.waitingSince)
    ? "This is the runner's last report, not a live view. The full check is the big test at the end of a batch. Only one runs on the PC at a time, so this batch waits its turn. The wait does not count as building time."
    :  `This is the runner's last report, not a live view: it saves one every ${s.saveEveryMinutes ?? 10} min while a batch builds. "Last sign of life" is when Claude last did a step.`;

/**
 * BL-83: what changed in a batch between the pick and the start of its session, one plain sentence each: "BT-279 was added to
 * this batch after you picked it." [] = nothing changed.
 */
export function changedNotes(l: StatusLine): string[] {
  if (!l.nowIds) return [];
  const picked = l.entry.ids;
  const added = l.nowIds.filter((i) => !picked.includes(i));
  const gone = picked.filter((i) => !l.nowIds!.includes(i) && !l.leftOut?.some((o) => o.id === i)); // BL-84 says why itself
  const were = (ids: string[]) => `${ids.join(', ')} ${ids.length === 1 ? 'was' : 'were'}`;
  return [
    ...(added.length ? [`${were(added)} added to this batch after you picked it.`] : []),
    ...(gone.length ? [`${were(gone)} in this batch when you picked it, but not when the runner started it (built, moved, taken out or stuck by then).`] : []),
  ];
}

/** BL-84: why an item was left out, in plain words. */
const LEFT_OUT_WORDS: Record<LeftOutItem['why'], string> = {
  blocked: "it is stuck, so it can't be built yet.",
  'not built': 'the session did not build it. It is still in the plan.',
  'not in the plan': 'it is not in the plan any more.',
};
/** Under a batch's line, one plain sentence each: what changed since the pick (BL-83), what was left out and why (BL-84). */
export const lineNotes = (l: StatusLine): string[] => [...changedNotes(l), ...(l.leftOut ?? []).map((o) => `${o.id} was left out: ${LEFT_OUT_WORDS[o.why]}`)];

/** "footykit Batch J", or "boardkit BD-9". */
export const lineName = (e: RunEntry) => (e.letter ? `${e.repo} Batch ${e.letter}` : `${e.repo} ${e.ids[0] ?? ''}`);

/** "The runner is working: batch 3 of 11 · footykit Batch J · started 00:31. Last report 00:31." */
export function runningSentence(s: RunnerStatus, now = new Date()): string {
  const total = s.lines.length;
  const at = s.lines.findIndex((l) => l.state === 'building');
  const last = `Last report ${when(s.updatedAt, now)}.`;
  if (at < 0) {
    const done = s.lines.filter((l) => l.state !== 'waiting').length;
    return `The runner is working: ${done} of ${total} done, the next one is starting. ${last}`;
  }
  const l = s.lines[at]!;
  return `The runner is working: batch ${at + 1} of ${total} · ${lineName(l.entry)}${l.continued ? ` (${CONTINUED})` : l.again ? ` (${ANSWERED.toLowerCase()})` : ''}${l.detail ? ` · started ${when(l.detail, now)}` : ''}. ${last}`;
}

/**
 * BL-65: "The last run was cut off at 09:12 (the PC went off or the runner was closed) while building gauntlet Batch R.
 * Start the runner to go on."
 */
export function cutOffSentence(s: RunnerStatus, now = new Date()): string {
  const l = s.lines.find((x) => x.state === 'cut off');
  return `The last run was cut off at ${when(s.cutOffAt ?? s.updatedAt, now)} (the PC went off or the runner was closed)${l ? ` while building ${lineName(l.entry)}` : ''}. Start the runner to go on.`;
}

export const staleSentence = (s: RunnerStatus, now = new Date()) => `No word from the runner since ${when(s.updatedAt, now)}. It may have been closed. If its window is gone, start it again.`;

/** "Last run ended 02:10: 9 built, 1 stopped (calendarkit Batch K), 1 not reached." */
export function endedSentence(s: RunnerStatus, now = new Date()): string {
  const of = (st: StatusLine['state']) => s.lines.filter((l) => l.state === st);
  const stopped = of('stopped');
  const parts = [
    `${of('built').length} built`,
    stopped.length && `${stopped.length} stopped (${stopped.map((l) => lineName(l.entry)).join(', ')})`,
    of('skipped').length && `${of('skipped').length} skipped`,
    of('not reached').length && `${of('not reached').length} not reached`,
  ].filter(Boolean);
  return `Last run ended ${when(s.endedAt ?? s.updatedAt, now)}: ${parts.join(', ')}.`;
}

export interface LineMark {
  mark: '✓' | '▶' | '■' | '–' | '✗' | '↻' | '⧗';
  /** The words beside the mark. */
  text: string;
  /** Hover: the session's last line, or why it was skipped. */
  title: string;
  /** Built, stopped or skipped in this run: nothing to move. */
  done: boolean;
  building: boolean;
  /** BL-78: building, and standing in line for the PC's full check now. */
  inLine?: boolean;
}

/** One list line's mark from the run's report; null = waiting (no mark), not reached, or not in that run. */
export function lineMark(s: RunnerStatus, e: RunEntry, now = new Date()): LineMark | null {
  const l = s.lines.find((x) => runEntryKey(x.entry) === runEntryKey(e));
  if (!l) return null;
  // BL-65: a line built again after a cut-off says so.
  const cont = l.continued ? `, ${CONTINUED}` : '';
  const late = l.late ? `${LATE} · ` : ''; // BL-79
  const back = l.again ? `${ANSWERED} · ` : late;
  if (l.state === 'built') return { mark: '✓', text: `${l.again ? `${ANSWERED} · built again` : `${late}built`}${l.detail ? ` (v${l.detail})` : ''}${cont}`, title: ['Built in the last run.', ...lineNotes(l)].join(' '), done: true, building: false };
  const c = l.state === 'building' ? buildClock(l, now) : null;
  if (c?.waiting) return { mark: '⧗', text: `${back}${c.waiting}${cont}`, title: `Built for ${c.built ?? 0} min. Now it waits its turn for the big test at the end: only one runs on the PC at a time`, done: false, building: true, inLine: true }; // BL-78
  if (l.state === 'building') return { mark: '▶', text: `${back}building now${l.detail ? ` (since ${when(l.detail, now)})` : ''}${cont}`, title: 'The runner is building this one', done: false, building: true };
  if (l.state === 'stopped') {
    // BL-67: never a bare "stopped": whether the runner went on, and which IDs were not built.
    const said = lastWords(l.detail);
    const built = builtSentence(l);
    const told = { ...l.entry, ids: toldIds(l) }; // BL-83
    const left = leftBehind(told, l.left); // BL-80
    return { mark: '■', text: `${stopSentence(s, l)}${cont}${left ? ` · ${left.short}` : ''}`, title: [leftSentence(told, l.left), built, said && `${LAST_WORDS}: ${said.text}`].filter(Boolean).join(' ') || 'This batch stopped', done: true, building: false };
  }
  if (l.state === 'cut off') return { mark: '✗', text: 'cut off', title: 'The run was cut off while this was being built (the PC went off or the runner was closed). Start the runner to go on: it builds this again first.', done: false, building: false };
  if (l.state === 'skipped') return { mark: '–', text: `${back}skipped`, title: l.detail ? `Skipped: ${l.detail}` : 'Skipped', done: true, building: false };
  // BL-75: it stopped on a question, the answer came, and it waits for its turn at the end of the run (or the run ended first).
  if (l.again) return l.state === 'waiting' ? { mark: '↻', text: `${ANSWERED} · built at the end of this run`, title: 'You answered its question, so the runner builds it once more', done: false, building: false } : { mark: '–', text: `${ANSWERED} · not reached`, title: l.detail ?? 'The run ended first', done: false, building: false };
  if (l.late && l.state === 'waiting') return { mark: '↻', text: `${late}built at the end of this run`, title: 'Its folder is ready now, so the runner builds it after all', done: false, building: false };
  return null;
}

const mid = (d: { min: number; max: number }) => (d.min + d.max) / 2;

/**
 * BL-63: a run list line's guessed minutes, read when the run starts: the build estimates of its items (the middle of
 * a range) plus the suite once (the largest of its items' suite guesses). null when an item is not in the plan or has
 * no readable estimate.
 */
export function batchGuess(data: Pick<Data, 'projects'>, e: RunEntry): number | null {
  const p = data.projects.find((x) => x.repo.toLowerCase() === e.repo.toLowerCase());
  if (!p || !e.ids.length) return null;
  const items = p.planned.flatMap((s) => s.items);
  let build = 0;
  let suite = 0;
  for (const id of e.ids) {
    const est = items.find((i) => i.id === id)?.estimate;
    if (!est?.ok || !est.build || !est.suite) return null;
    build += mid(est.build);
    suite = Math.max(suite, mid(est.suite));
  }
  return Math.round(build + suite);
}
