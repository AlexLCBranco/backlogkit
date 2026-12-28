// BL-63: the Runner page's numbers, from RUNNER_STATUS.md. The runner reports only when a batch starts and when it
// ends, so between two reports the bars move by the clock against the guessed minutes, never by what the session is
// really doing. Every number that is a guess says "about" or "a guess". Pure functions (the page passes the clock).
import { ANSWERED, CONTINUED, LATE, toldIds, type RunnerStatus, type StatusLine } from '../lib/runner-status.mjs';
import { buildClock, lineName, runPhase, when, type RunPhase } from './runStatus';
import { needsYouSentence, stopSentence } from './runnerStop';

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
  /** "About 25 min left · should end around 04:40 (a guess)", "No guess: … has no time estimate", or null. */
  leftText: string | null;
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

/** BL-85: other words for a stopped line (lastStop.ts); null = the usual ones. */
type StopWords = (l: StatusLine) => string | null;

/** Everything the Runner page shows about a run, at this moment. */
export function runProgress(s: RunnerStatus, now = new Date(), stop: StopWords = () => null, needs?: (l: StatusLine) => boolean): Progress {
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

  let leftText: string | null = null;
  if (minutes && phase === 'running') {
    const ahead = s.lines.filter((l) => l.state === 'waiting' || l.state === 'building');
    const noGuess = ahead.find((l) => typeof l.guess !== 'number');
    if (noGuess) leftText = `No guess: ${lineName(noGuess.entry)} has no time estimate.`;
    else if (ahead.length) {
      const left = Math.round(
        ahead.reduce((a, l) => a + (l.state === 'building' ? Math.max(0, l.guess! - (buildClock(l, now).built ?? 0)) : l.guess!), 0),
      );
      const end = new Date(now.getTime() + left * 60_000);
      leftText = `About ${left} min left · should end around ${when(end.toISOString(), now)} (a guess)`;
    }
  }

  let stoppedText: string | null = null;
  const cut = s.lines.find((l) => l.state === 'cut off');
  if (phase === 'cut off') stoppedText = cut ? `The run was cut off at ${lineName(cut.entry)}.` : 'The run was cut off between two batches.';
  if (phase === 'ended' && !finished) {
    const at = s.lines.find((l) => l.state === 'stopped') ?? s.lines.find((l) => l.state === 'not reached');
    if (at) stoppedText = at.state === 'stopped' ? `The run stopped at ${lineName(at.entry)}.` : `The run ended before ${lineName(at.entry)}.`;
  }
  return { phase, mode: minutes ? 'minutes' : 'count', done, total, fill, percent, barText, leftText, stoppedText, needsYou: needsYouSentence(s, needs), rows };
}
