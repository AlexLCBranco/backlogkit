// BL-67: what the Runner page and the Run list box say about a batch that stopped. A stopped batch never reads as a bare
// "stopped" (the owner read that as "the runner stopped"): it says whether the runner went on, which IDs the runner did
// not find in BUILT.md (only when the status file says so: never guessed), what waits on the owner (the item's Blocked
// question from that repo's FEATURE_BACKLOG.md on main, else the repo's REPORTS.md), and the session's last words as
// plain text in a fold. Pure functions.
import { ANSWERED, LATE, MAX_WHY, type RunnerStatus, type StatusLine } from '../lib/runner-status.mjs';
import { lineName } from './runStatus';
import type { Data } from './types';
import { askLines, asksOwner, stuckCardId } from './waits';

export const STOP_WENT_ON = 'This batch stopped · the runner went on to the next one';
export const STOP_ENDED_HERE = 'This batch stopped · the run ended here';
/** BL-75: it came back once because its question was answered, and stopped again. */
export const STOP_AGAIN = `${ANSWERED} · stopped again`;
export const LAST_WORDS = "The session's last words";
/** BL-85: the fold's name when the session left no last words. */
export const WHAT_HAPPENED = 'What happened in that run';
export const CUT_SHORT = '… (cut short)';
export const NO_QUESTION = 'No question found. Read the report';
export const WAITING_ANSWER = 'Waiting on your answer:';

const WORKED: StatusLine['state'][] = ['built', 'stopped', 'skipped', 'building', 'cut off'];

/** Did the runner go on after this stopped line (a later line was worked on, or the run is still going with lines left)? */
export function wentOn(s: RunnerStatus, l: StatusLine): boolean {
  const at = s.lines.indexOf(l);
  // BL-79: a batch the runner came back to at the end was built after every line of the list: only such lines come later.
  const later = at < 0 ? [] : s.lines.slice(at + 1).filter((x) => !l.late || x.late);
  if (later.some((x) => WORKED.includes(x.state))) return true;
  // BL-75: a batch that came back is built after every other line, wherever it stands on the list.
  const back = l.again ? [] : s.lines.filter((x) => x.again || (x.late && !l.late));
  if (back.some((x) => WORKED.includes(x.state))) return true;
  return s.state === 'running' && later.length + back.length > 0;
}

/** Point 1: the words for a stopped line, never a bare "stopped". */
export const stopSentence = (s: RunnerStatus, l: StatusLine): string => (l.again ? STOP_AGAIN : `${l.late ? `${LATE} · ` : ''}${wentOn(s, l) ? STOP_WENT_ON : STOP_ENDED_HERE}`);

/** Point 2: "Not built: FK-134. Built: FK-135.", or null when the status file did not say (an old file). */
export function builtSentence(l: StatusLine): string | null {
  if (!l.notBuilt || !l.builtIds || (!l.notBuilt.length && !l.builtIds.length)) return null;
  return [l.notBuilt.length && `Not built: ${l.notBuilt.join(', ')}.`, l.builtIds.length && `Built: ${l.builtIds.join(', ')}.`].filter(Boolean).join(' ');
}

/**
 * Point 4: the session's last line as plain text (no Markdown marks), and whether it was cut short (the runner cuts a
 * line to 200 characters and ends it with "…"; an older runner cut it with no mark, so a line of the full length counts too).
 */
export function lastWords(detail: string | null | undefined): { text: string; cut: boolean } | null {
  const raw = String(detail ?? '').trim();
  if (!raw) return null;
  const cut = raw.endsWith('…') || String(detail).length >= MAX_WHY - 1;
  const text = raw
    .replace(/\*\*|__|`/g, '')
    .replace(/…$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return { text: cut ? `${text}${CUT_SHORT}` : text, cut };
}

export interface StopNeed {
  id: string;
  /** The item's Blocked questions, word for word; null = it asks nothing (read the report). */
  question: string | null;
  /** The id of its card under "Your turn › Answer these" on the home page. */
  card: string | null;
  /** The repo's REPORTS.md on GitHub, or null when the site has no GitHub address for it. */
  report: string | null;
}

/** Point 3: for each ID not built, what waits on the owner. */
export function stopNeeds(data: Pick<Data, 'projects'>, l: StatusLine): StopNeed[] {
  const p = data.projects.find((x) => x.repo.toLowerCase() === l.entry.repo.toLowerCase());
  const repo = p?.repo ?? l.entry.repo;
  const report = p?.github?.url ? `${p.github.url}/blob/${p.github.defaultBranch ?? 'main'}/REPORTS.md` : null;
  const items = (p?.planned ?? []).flatMap((s) => s.items);
  // BL-80: an item that is finished on the PC waits for the push, not for an answer
  return (l.notBuilt ?? []).filter((id) => !l.left?.ids.includes(id)).map((id) => {
    const i = items.find((x) => x.id === id);
    const note = i?.blocked ? i.blockedNote?.text : null;
    if (note && asksOwner(note)) return { id, question: askLines(note).questions.join(' '), card: stuckCardId(repo, id), report };
    return { id, question: null, card: null, report };
  });
}

/** Point 5: "1 batch stopped and needs you: footykit Batch M", or null when none did. `needs`: does this stopped line need the owner? */
export function needsYouSentence(s: RunnerStatus, needs: (l: StatusLine) => boolean = () => true): string | null {
  const stopped = s.lines.filter((l) => l.state === 'stopped' && needs(l));
  if (!stopped.length) return null;
  const n = stopped.length;
  return `${n} ${n === 1 ? 'batch' : 'batches'} stopped and ${n === 1 ? 'needs' : 'need'} you: ${stopped.map((l) => lineName(l.entry)).join(', ')}`;
}

/** The Runner page row's id, so the "needs you" sentence can link to it. */
export const runnerRowId = (n: number) => `runner-row-${n + 1}`;

/** Opens the home page and scrolls to a card under "Answer these" (the same place "Your turn › Answer these" shows). */
export function goToCard(id: string) {
  const scroll = () => {
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return !!el;
  };
  if (scroll()) return;
  location.hash = '#/';
  let tries = 0;
  const t = setInterval(() => {
    if (scroll() || ++tries > 30) clearInterval(t);
  }, 100);
}
