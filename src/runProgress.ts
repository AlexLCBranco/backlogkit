// BL-63: the Runner page's numbers, from RUNNER_STATUS.md. The runner reports only when a batch starts and when it
// ends, so between two reports the bars move by the clock against the guessed minutes, never by what the session is
// really doing. Every number that is a guess says "about" or "a guess". Pure functions (the page passes the clock).
import { ANSWERED, CONTINUED, LATE, toldIds, type RunnerStatus, type StatusLine } from '../lib/runner-status.mjs';
import { buildClock, lineName, runPhase, when, type RunPhase } from './runStatus';
import { needsYouSentence, stopSentence } from './runnerStop';
import type { Data } from './types';

/** A batch being built fills at most this much of its share until the runner reports it done. */
export const BUILDING_CAP = 0.95;

export type RowKind = StatusLine['state'];

export interface ProgressRow {
  kind: RowKind;
  /** "calendarkit Batch S · CK-101" */
  name: string;
  /** ✓ built, ▶ building, ⧗ in line for the full check, ■ stopped, – skipped; '' waiting / not reached. */
  mark: string;
  /** Its own small bar, 0 to 1. */
  fill: number;
  /** Building past its guess: the bar waits at 95% in the warning colour. */
  over: boolean;
  /** BL-78: it stands in line for the PC's full check now. */
  inLine: boolean;
  /** "built v1.156.0 · took 37 min (guess was 45)" */
  words: string;
}

export interface Progress {
  phase: RunPhase;
  /** minutes: the bars use the guesses; count: an old file without minutes, batches only. */
  mode: 'minutes' | 'count';
  /** Built or skipped. */
  done: number;
  total: number;
  /** The whole-run bar, 0 to 1. */
  fill: number;
  percent: number;
  /** "3 of 5 batches done · about 68%" */
  barText: string;
  /**
   * BL-89: while a run is going, always: "Should end around 04:40 · about 6 h 10 min left (a guess)"; once it is over:
   * "Ended 04:52 · took 7 h 02 min (the first guess was 6 h 30)". null = cut off, no word, or an old file without minutes.
   */
  endText: string | null;
  /** An ended run that did not finish: where it stopped. BL-65: a cut-off run: where it was cut off. */
  stoppedText: string | null;
  /** BL-67: "1 batch stopped and needs you: footykit Batch M" (stopped batches are not counted as done), or null. */
  needsYou: string | null;
  rows: ProgressRow[];
}

const fillsForSure = (k: RowKind) => k === 'built' || k === 'skipped';
const MARKS: Partial<Record<RowKind, string>> = { built: '✓', building: '▶', stopped: '■', skipped: '–', 'cut off': '✗' };

/** "calendarkit Batch S · CK-101", or "boardkit BD-9". */
export const rowName = (l: StatusLine) => (l.entry.letter ? `${lineName(l.entry)} · ${toldIds(l).join(', ')}` : lineName(l.entry));

function rowWords(s: RunnerStatus, l: StatusLine, now: Date, minutes: boolean, stop: StopWords): { words: string; fill: number; over: boolean } {
  const w = rowWordsOf(s, l, now, minutes, stop);
  // BL-75: a batch that came back after an answer says so ("stopped again" is said by stopSentence).
  if (l.again && l.state !== 'stopped') w.words = `${ANSWERED} · ${l.state === 'built' ? w.words.replace(/^built/, 'built again') : w.words}`;
  else if (l.late && l.state !== 'stopped') w.words = `${LATE} · ${w.words}`; // BL-79
  // BL-65: a line built again after a cut-off says so.
  return l.continued ? { ...w, words: `${w.words} · ${CONTINUED}` } : w;
}

function rowWordsOf(s: RunnerStatus, l: StatusLine, now: Date, minutes: boolean, stop: StopWords): { words: string; fill: number; over: boolean } {
  const g = l.guess ?? null;
  const guessWas = minutes ? (g === null ? ' (no guess)' : ` (guess was ${g})`) : '';
  // BL-78: "took" and "so far" are building time only; the time in line for the full check is said beside it.
  const inLine = l.waited ? ` · waited ${l.waited} min for the full check` : '';
  const took = typeof l.took === 'number' ? ` · took ${l.took} min${guessWas}${inLine}` : '';
  switch (l.state) {
    case 'built':
      return { words: `built${l.detail ? ` v${l.detail}` : ''}${took}`, fill: 1, over: false };
    case 'skipped':
      return { words: `skipped${l.detail ? `: ${l.detail}` : ''}`, fill: 1, over: false };
    case 'stopped':
      // BL-67: never a bare "stopped"; the session's last words are in a fold on the row (RunnerPage).
      return { words: `${stop(l) ?? stopSentence(s, l)}${took}`, fill: 0, over: false };
    case 'cut off':
      return { words: `cut off${l.detail ? ` (building since ${when(l.detail, now)})` : ''}. Start the runner to go on: it builds this again first.`, fill: 0, over: false };
    case 'not reached':
      return { words: `not reached${l.detail ? `: ${l.detail}` : ''}`, fill: 0, over: false };
    case 'waiting':
      return { words: minutes ? `waiting · ${g === null ? 'no guess' : `guess ${g} min`}` : 'waiting', fill: 0, over: false };
    case 'building': {
      const { built: so, waiting } = buildClock(l, now);
      const parts = [waiting ?? 'building'];
      if (waiting && so !== null) parts.push(`built for ${so} min`);
      else if (so !== null) parts.push(`${so} min so far${l.detail ? ` (since ${when(l.detail, now)})` : ''}${inLine}`);
      if (!minutes) return { words: parts.join(' · '), fill: 0, over: false };
      if (g === null) return { words: [...parts, 'no guess'].join(' · '), fill: 0, over: false };
      parts.push(`guess ${g} min`);
      const over = so !== null && so > g;
      if (over) parts.push(`over the guess by ${so - g} min`);
      const fill = so === null || g === 0 ? (g === 0 ? BUILDING_CAP : 0) : Math.min(BUILDING_CAP, so / g);
      return { words: parts.join(' · '), fill, over };
    }
  }
}

/** BL-89: how many of a repo's newest measured times make its "usual" time. */
export const USUAL_OF = 10;

/**
 * BL-89: what a repo's batches usually take: the average of the newest "took N min" numbers in its BUILT.md, in whole
 * minutes; null = none measured. `without`: IDs left out (what this run built itself, for the guess it started with).
 */
export function usualMinutes(data: Pick<Data, 'projects'> | undefined, repo: string, without: string[] = []): number | null {
  const p = data?.projects.find((x) => x.repo.toLowerCase() === repo.toLowerCase());
  const took = (p?.built ?? [])
    .flatMap((d) => d.items)
    .filter((i) => i.took?.build && !(i.id && without.includes(i.id)))
    .slice(0, USUAL_OF)
    .map((i) => (i.took!.build!.min + i.took!.build!.max) / 2);
  return took.length ? Math.round(took.reduce((a, b) => a + b, 0) / took.length) : null;
}

const MIN = 60_000;
/** "45 min", "6 h 10 min", "7 h 02 min"; short: "6 h 30". */
function spell(minutes: number, short = false): string {
  const h = Math.floor(minutes / 60);
  return h ? `${h} h ${String(minutes % 60).padStart(2, '0')}${short ? '' : ' min'}` : `${minutes} min`;
}

/** Milliseconds this batch was really built so far (the time in line for the full check left out). Exact, so that the end time never jumps back by a rounded minute. */
function builtMs(l: StatusLine, now: Date): number {
  const from = l.detail ? Date.parse(l.detail) : NaN;
  if (Number.isNaN(from)) return 0;
  const until = l.waitingSince ? Math.min(Date.parse(l.waitingSince), now.getTime()) : now.getTime();
  return Math.max(0, until - from - (l.waited ?? 0) * MIN);
}

/** The full-check waits seen in this run, per batch: all finished waits, shared by the batches that had their session. */
function usualWait(s: RunnerStatus): number {
  const had = s.lines.filter((l) => l.state === 'built' || l.state === 'stopped' || (l.state === 'building' && l.waited));
  return had.length ? had.reduce((a, l) => a + (l.waited ?? 0), 0) / had.length : 0;
}

/** BL-89: when the whole run should end, while it is going. */
function shouldEnd(s: RunnerStatus, now: Date, data?: Pick<Data, 'projects'>): string {
  const wait = usualWait(s);
  const counted: string[] = [];
  const unknown: string[] = [];
  let left = 0;
  for (const l of s.lines) {
    if (l.state !== 'waiting' && l.state !== 'building') continue;
    if (l.state === 'waiting') left += wait * MIN;
    let guess = l.guess ?? null;
    if (guess === null) {
      guess = usualMinutes(data, l.entry.repo);
      if (guess === null) unknown.push(lineName(l.entry));
      else counted.push(`${lineName(l.entry)} as ${guess} min`);
    }
    if (guess !== null) left += l.state === 'building' ? Math.max(0, guess * MIN - builtMs(l, now)) : guess * MIN;
  }
  const end = new Date(now.getTime() + left).toISOString();
  return [
    `${unknown.length ? 'At least: should' : 'Should'} end around ${when(end, now)}`,
    `about ${spell(Math.round(left / MIN))} left (a guess)`,
    counted.length && `counting ${counted.join(', ')}, ${counted.length === 1 ? "its repo's" : "their repos'"} usual`,
    unknown.length && `not counting ${unknown.join(', ')}: no time known`,
  ].filter(Boolean).join(' · ');
}

/** BL-89: when the run ended, how long it took, and the guess it started with. */
function hasEnded(s: RunnerStatus, now: Date, data?: Pick<Data, 'projects'>): string {
  const end = s.endedAt ?? s.updatedAt;
  const own = s.lines.flatMap(toldIds);
  const guesses = s.lines.map((l) => (l.guess === undefined ? null : (l.guess ?? usualMinutes(data, l.entry.repo, own))));
  const known = guesses.filter((g): g is number => g !== null);
  const first = known.length ? ` (the first guess was ${known.length < guesses.length ? 'at least ' : ''}${spell(known.reduce((a, b) => a + b, 0), true)})` : '';
  return `Ended ${when(end, now)} · took ${spell(Math.max(0, Math.round((Date.parse(end) - Date.parse(s.startedAt)) / MIN)))}${first}`;
}

/** BL-85: other words for a stopped line (lastStop.ts); null = the usual ones. */
type StopWords = (l: StatusLine) => string | null;

/** Everything the Runner page shows about a run, at this moment. */
export function runProgress(s: RunnerStatus, now = new Date(), stop: StopWords = () => null, needs?: (l: StatusLine) => boolean, data?: Pick<Data, 'projects'>): Progress {
  const phase = runPhase(s, now);
  const minutes = s.lines.some((l) => l.guess !== undefined);
  const rows: ProgressRow[] = s.lines.map((l) => ({ kind: l.state, name: rowName(l), mark: l.state === 'building' && l.waitingSince ? '⧗' : (MARKS[l.state] ?? ''), inLine: l.state === 'building' && !!l.waitingSince, ...rowWords(s, l, now, minutes, stop) }));
  const total = s.lines.length;
  const done = s.lines.filter((l) => fillsForSure(l.state)).length;
  // Each batch's share of the whole bar: its guess (a batch with none counts as the average guess); count mode: equal.
  const known = s.lines.map((l) => l.guess).filter((g): g is number => typeof g === 'number');
  const avg = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 1;
  const weight = (l: StatusLine) => (minutes ? Math.max(typeof l.guess === 'number' ? l.guess : avg, 0.5) : 1);
  const sum = s.lines.reduce((a, l) => a + weight(l), 0) || 1;
  let fill = s.lines.reduce((a, l, n) => a + weight(l) * (fillsForSure(l.state) ? 1 : l.state === 'building' && minutes ? rows[n]!.fill : 0), 0) / sum;
  if (!total) fill = 0;
  const finished = total > 0 && done === total;
  if (finished) fill = 1;
  else fill = Math.min(fill, 0.99);
  const percent = finished ? 100 : Math.floor(fill * 100);
  const exact = finished || !minutes;
  const barText = `${done} of ${total} ${total === 1 ? 'batch' : 'batches'} done · ${exact ? '' : 'about '}${percent}%`;

  const endText = phase === 'ended' ? hasEnded(s, now, data) : phase === 'running' && minutes ? shouldEnd(s, now, data) : null;

  let stoppedText: string | null = null;
  const cut = s.lines.find((l) => l.state === 'cut off');
  if (phase === 'cut off') stoppedText = cut ? `The run was cut off at ${lineName(cut.entry)}.` : 'The run was cut off between two batches.';
  if (phase === 'ended' && !finished) {
    const at = s.lines.find((l) => l.state === 'stopped') ?? s.lines.find((l) => l.state === 'not reached');
    if (at) stoppedText = at.state === 'stopped' ? `The run stopped at ${lineName(at.entry)}.` : `The run ended before ${lineName(at.entry)}.`;
  }
  return { phase, mode: minutes ? 'minutes' : 'count', done, total, fill, percent, barText, endText, stoppedText, needsYou: needsYouSentence(s, needs), rows };
}
