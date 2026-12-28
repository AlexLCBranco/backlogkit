// BL-85: a batch that stopped in a run that has ended, and is still on the Run list, says that the stop is old and what
// happens next: "Stopped in the last run (today 02:15) · the runner will try it again". What next comes from the lists
// as they are now (the same views as "If you start the runner now…"), never from the run. Pure functions.
import { leftBehind, toldIds, type RunnerStatus, type StatusLine } from '../lib/runner-status.mjs';
import { runEntryKey } from '../lib/run-list.mjs';
import { batchOfEntry, projectBatches, runEntryView, willUnstick } from './runList';
import { DEFAULT_SORT } from './sort';
import { runPhase, when } from './runStatus';
import { stopSentence, WAITING_ANSWER } from './runnerStop';
import type { Data } from './types';
import { askLines, asksOwner, codeIndex, stuckCardId } from './waits';

export const TRY_AGAIN = 'the runner will try it again';
export const STUCK_SKIPPED = 'stuck, it will be skipped';

export interface LastStop {
  /** "Stopped in the last run (today 02:15) · the runner will try it again" */
  text: string;
  /** The same, but only "waiting on your answer": for the Runner page, which shows the question itself under the row. */
  short: string;
  /** What the label said during the run ("This batch stopped · the run ended here"): the first line of the fold. */
  was: string;
  /** Items of the batch that ask the owner something: the questions word for word, and the card that answers each. */
  asks: { id: string; question: string; card: string }[];
  /** It needs the owner (a question, or work left on the PC): the warning colour. Else the plain grey of a note. */
  warn: boolean;
  /** A start now would build it (the label says "the runner will try it again"). */
  again: boolean;
}

/** "today 02:15", "yesterday 02:15", else "2026-12-14 02:15" (the clock of the PC the page is open on). */
export function dayTime(iso: string, now = new Date()): string {
  const w = when(iso, now);
  return /^\d\d:\d\d$/.test(w) ? `today ${w}` : w;
}

/** null = the label stays as it is: not stopped, the run has not ended, or the batch is not on the Run list any more. */
export function lastStop(data: Data, s: RunnerStatus, l: StatusLine, now = new Date()): LastStop | null {
  if (l.state !== 'stopped' || runPhase(s, now) !== 'ended') return null;
  const list = data.runList?.entries ?? [];
  const key = runEntryKey(l.entry);
  const entry = list.find((x) => runEntryKey(x) === key);
  if (!entry) return null;
  const index = codeIndex(data);
  const view = runEntryView(data, entry, index);
  const p = data.projects.find((x) => x.repo.toLowerCase() === entry.repo.toLowerCase());
  const batch = p && view.state !== 'built' ? batchOfEntry(projectBatches(p, index), entry) : null;
  const asks = (batch?.items ?? [])
    .filter((i) => i.id && i.blocked && asksOwner(i.blockedText))
    .map((i) => ({ id: i.id!, question: askLines(i.blockedText).questions.join(' '), card: stuckCardId(p!.repo, i.id!) }));
  // a stuck line that a line above it frees is built too (BL-61); the sort only orders willUnstick's answer
  const builtNow = view.state === 'ready' || (view.state === 'blocked' && willUnstick(data, list, DEFAULT_SORT).items.some((u) => !u.warn && u.ownKey === key));
  const left = leftBehind({ ...l.entry, ids: toldIds(l) }, l.left); // BL-80: the folder needs the owner first
  const say = (question: string) => [
    `Stopped in the last run (${dayTime(s.endedAt ?? s.updatedAt, now)})`,
    left ? left.short : builtNow ? TRY_AGAIN : null,
    asks.length ? question : null,
    !left && !builtNow && !asks.length && batch && !batch.open.length ? STUCK_SKIPPED : null,
  ].filter(Boolean).join(' · ');
  return { text: say(`${WAITING_ANSWER} ${asks.map((a) => a.question).join(' ')}`), short: say('waiting on your answer'), was: stopSentence(s, l), asks, warn: !!left || asks.length > 0, again: !left && builtNow };
}
