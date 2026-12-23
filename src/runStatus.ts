// BL-62: what the Run list box says about the build runner's run, from RUNNER_STATUS.md (the runner writes it at four
// moments: a run starts, a batch starts, a batch ends, the run ends). The page can't watch the PC: it always says
// "last report <time>", never "live", and a "running" report that is too old turns into "no word since". Pure functions.
import { ANSWERED, CONTINUED, type RunnerStatus, type StatusLine } from '../lib/runner-status.mjs';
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

/**
 * BL-66: "Building gauntlet · Batch R · 27 min so far · last sign of life 4 min ago." while a batch builds; null for a
 * runner that does not save between (an old status file) or when nothing is being built.
 */
export function lifeSentence(s: RunnerStatus, now = new Date()): string | null {
  if (s.state !== 'running' || !s.lastSignAt || !s.saveEveryMinutes) return null;
  const l = s.lines.find((x) => x.state === 'building');
  if (!l) return null;
  const so = l.detail && !Number.isNaN(Date.parse(l.detail)) ? ` · ${minutesAgo(l.detail, now)} min so far` : '';
  return `Building ${l.entry.letter ? `${l.entry.repo} · Batch ${l.entry.letter}` : lineName(l.entry)}${so} · last sign of life ${agoWords(s.lastSignAt, now)}.`;
}

/** BL-66: said right after lifeSentence: what "last sign of life" is, and that it is not live. */
export const lifeNote = (s: Pick<RunnerStatus, 'saveEveryMinutes'>) =>
  `This is the runner's last report, not a live view: it saves one every ${s.saveEveryMinutes ?? 10} min while a batch builds. "Last sign of life" is when Claude last did a step.`;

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
  mark: '✓' | '▶' | '■' | '–' | '✗' | '↻';
  /** The words beside the mark. */
  text: string;
  /** Hover: the session's last line, or why it was skipped. */
  title: string;
  /** Built, stopped or skipped in this run: nothing to move. */
  done: boolean;
  building: boolean;
}

/** One list line's mark from the run's report; null = waiting (no mark), not reached, or not in that run. */
export function lineMark(s: RunnerStatus, e: RunEntry, now = new Date()): LineMark | null {
  const l = s.lines.find((x) => runEntryKey(x.entry) === runEntryKey(e));
  if (!l) return null;
  // BL-65: a line built again after a cut-off says so.
  const cont = l.continued ? `, ${CONTINUED}` : '';
  if (l.state === 'built') return { mark: '✓', text: `${l.again ? `${ANSWERED} · built again` : 'built'}${l.detail ? ` (v${l.detail})` : ''}${cont}`, title: 'Built in the last run', done: true, building: false };
  if (l.state === 'building') return { mark: '▶', text: `${l.again ? `${ANSWERED} · ` : ''}building now${l.detail ? ` (since ${when(l.detail, now)})` : ''}${cont}`, title: 'The runner is building this one', done: false, building: true };
  if (l.state === 'stopped') {
    // BL-67: never a bare "stopped": whether the runner went on, and which IDs were not built.
    const said = lastWords(l.detail);
    const built = builtSentence(l);
    return { mark: '■', text: `${stopSentence(s, l)}${cont}`, title: [built, said && `${LAST_WORDS}: ${said.text}`].filter(Boolean).join(' ') || 'This batch stopped', done: true, building: false };
  }
  if (l.state === 'cut off') return { mark: '✗', text: 'cut off', title: 'The run was cut off while this was being built (the PC went off or the runner was closed). Start the runner to go on: it builds this again first.', done: false, building: false };
  if (l.state === 'skipped') return { mark: '–', text: `${l.again ? `${ANSWERED} · ` : ''}skipped`, title: l.detail ? `Skipped: ${l.detail}` : 'Skipped', done: true, building: false };
  // BL-75: it stopped on a question, the answer came, and it waits for its turn at the end of the run (or the run ended first).
  if (l.again) return l.state === 'waiting' ? { mark: '↻', text: `${ANSWERED} · built at the end of this run`, title: 'You answered its question, so the runner builds it once more', done: false, building: false } : { mark: '–', text: `${ANSWERED} · not reached`, title: l.detail ?? 'The run ended first', done: false, building: false };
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
