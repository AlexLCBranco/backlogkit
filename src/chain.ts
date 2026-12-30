// BL-87: how far a repo's batches got, as one strip: "Chain: A built 12:40 · Q built 13:10 · R is next · S waiting". Two
// builders, one way to read it: a chat that builds batch after batch (BL-86; its lines in REPORTS.md, lib/chain.mjs) and
// the build runner (RUNNER_STATUS.md). The site only knows what they reported, and says so. Pure functions.
import type { Chain, ChainBatch } from '../lib/chain.mjs';
import { leftBehind, toldIds, type RunnerStatus, type StatusLine } from '../lib/runner-status.mjs';
import { chainCopy } from './batches';
import { lastStop } from './lastStop';
import { projectBatches } from './runList';
import { lineMark, runPhase, when } from './runStatus';
import { lastWords, stopNeeds } from './runnerStop';
import type { Data, Project } from './types';
import { codeIndex } from './waits';

/** A chain with no new line for this long says "No word since …". */
export const QUIET_HOURS = 3;
/** How many days a chain or a run that left something unbuilt stays on the page (one that built all: its last day only). */
export const STRIP_DAYS = 7;
export const CHAIN_WHAT = 'A chain is one Claude Code chat that builds a project’s batches one after another.';
const CANT_SEE = 'The site cannot see whether it is still working.';
export const CHAIN_NOTE = `This is the last thing the chat reported. ${CANT_SEE}`;
export const RUNNER_NOTE = `This is the last thing the runner reported. ${CANT_SEE}`;
export const NOTHING_LEFT = 'Nothing that is left can be built now.';

export type PieceKind = 'built' | 'next' | 'building' | 'waiting' | 'stopped' | 'left';
export interface Piece {
  name: string;
  kind: PieceKind;
  /** "built 12:40", "is next", "waiting", "stopped: the tests failed". */
  words: string;
  report: { heading: string; text: string } | null;
}
export interface Strip {
  key: string;
  repo: string;
  who: 'chat' | 'runner';
  phase: 'running' | 'quiet' | 'ended';
  pieces: Piece[];
  /** The sentence under it: the last word, and what the site can't see. */
  said: string;
  /** A stopped piece, or no word for long: what to copy to go on from there; null = no button. */
  goOn: { label: string; copy: string } | null;
  /** It should go on, but every item left is stuck. */
  nothingLeft: boolean;
}

export const GO_ON_LABEL = 'Copy: go on from here';
/** The runner left finished work on the PC (BL-80): that is pushed before anything new is built in the folder. */
export const FINISH_LABEL = 'Copy: finish this first';

const pad = (n: number) => String(n).padStart(2, '0');
const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Whether a strip whose last news is of `day` still shows. */
function fresh(day: string, done: boolean, now: Date): boolean {
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (done ? 0 : STRIP_DAYS - 1));
  return day >= dayOf(from);
}

/** The message that builds what still waits in a repo: every batch, or the only one; null = nothing can be built now. */
export function goOnMessage(data: Data, p: Project): string | null {
  const batches = projectBatches(p, codeIndex(data));
  return chainCopy(batches) ?? batches.find((b) => b.open.length)?.copy ?? null;
}
const goOn = (data: Data, p: Project | undefined, wanted: boolean): Pick<Strip, 'goOn' | 'nothingLeft'> => {
  const copy = wanted && p ? goOnMessage(data, p) : null;
  return { goOn: copy ? { label: GO_ON_LABEL, copy } : null, nothingLeft: wanted && !copy };
};

function chainPiece(b: ChainBatch, now: Date): Piece {
  const words = { built: b.at ? `built ${when(b.at, now)}` : 'built', next: 'is next', waiting: 'waiting', stopped: `stopped${b.why ? `: ${b.why}` : ''}`, 'not reached': 'not started' }[b.state];
  return { name: b.name, kind: b.state === 'not reached' ? 'left' : b.state, words, report: b.report };
}

/** The strip of a repo's last chain; null = it has none, or it is old. */
export function chainStrip(data: Data, p: Project, now = new Date()): Strip | null {
  const c: Chain | null = p.chain ?? null;
  if (!c) return null;
  const done = c.batches.every((b) => b.state === 'built');
  const ended = !!c.endedOn;
  if (!fresh(c.lastAt ? dayOf(new Date(c.lastAt)) : c.lastOn, ended && done, now)) return null;
  // With no time from GitHub only the day is known: quiet once that day is over.
  const quiet = !ended && (c.lastAt ? now.getTime() - Date.parse(c.lastAt) >= QUIET_HOURS * 3_600_000 : c.lastOn < dayOf(now));
  const last = c.lastAt ? when(c.lastAt, now) : c.lastOn;
  const said = ended ? `The chat said the chain ended ${c.endedAt ? when(c.endedAt, now) : c.endedOn}.` : `${quiet ? 'No word since' : 'Last word'} ${last}. ${CHAIN_NOTE}`;
  return {
    key: `${p.repo}:chat`,
    repo: p.repo,
    who: 'chat',
    phase: ended ? 'ended' : quiet ? 'quiet' : 'running',
    pieces: c.batches.map((b) => chainPiece(b, now)),
    said,
    ...goOn(data, p, quiet || (ended && !done && c.batches.some((b) => b.state === 'stopped'))),
  };
}

function runnerPiece(data: Data, p: Project | undefined, s: RunnerStatus, l: StatusLine, now: Date): Piece {
  const name = l.entry.letter ?? l.entry.ids[0] ?? '';
  const report = l.state === 'built' ? (p?.reports.find((r) => (l.entry.letter ? r.batch === l.entry.letter && r.ids.some((id) => l.entry.ids.includes(id)) : r.batch === null && r.ids.includes(name))) ?? null) : null;
  const piece = (kind: PieceKind, words: string): Piece => ({ name, kind, words, report });
  if (l.state === 'built') return piece('built', `built${l.detail ? ` (v${l.detail})` : ''}`);
  if (l.state === 'building') return piece('building', lineMark(s, l.entry, now)?.text ?? 'building now');
  if (l.state === 'waiting') return piece('waiting', 'waiting');
  if (l.state === 'not reached') return piece('left', 'not started');
  if (l.state === 'skipped') return piece('left', `skipped${l.detail ? `: ${l.detail}` : ''}`);
  if (l.state === 'cut off') return piece('stopped', 'stopped: the PC went off or the runner was closed');
  const old = lastStop(data, s, l, now); // BL-85: a stop the runner simply tries again is not red
  if (old && !old.warn) return piece('left', old.text.replace(/^S/, 's'));
  const asks = stopNeeds(data, l).flatMap((n) => (n.question ? [n.question] : []));
  const why = asks.length ? `it asks you: ${asks.join(' ')}` : lastWords(l.detail)?.text.replace(/^stopped:\s*/i, '');
  return piece('stopped', `stopped${why ? `: ${why}` : ''}`);
}

/** One strip per repo of the runner's last run, in the run's order; none when the run is old. */
export function runnerStrips(data: Data, now = new Date()): Strip[] {
  const s = data.runnerStatus;
  if (!s) return [];
  const phase = runPhase(s, now);
  const over = phase === 'ended' || phase === 'cut off';
  const last = s.endedAt ?? s.cutOffAt ?? s.updatedAt;
  return [...new Set(s.lines.map((l) => l.entry.repo))].flatMap((repo) => {
    const p = data.projects.find((x) => x.repo.toLowerCase() === repo.toLowerCase());
    const left = over ? s.lines.filter((l) => l.entry.repo === repo).map((l) => leftBehind({ ...l.entry, ids: toldIds(l) }, l.left)).find(Boolean) : null;
    const pieces = s.lines.filter((l) => l.entry.repo === repo).map((l) => runnerPiece(data, p, s, l, now));
    if (!fresh(dayOf(new Date(last)), over && pieces.every((x) => x.kind === 'built'), now)) return [];
    const said = over ? `The runner said its run ${phase === 'cut off' ? 'was cut off' : 'ended'} ${when(last, now)}.` : `${phase === 'stale' ? 'No word since' : 'Last word'} ${when(s.updatedAt, now)}. ${RUNNER_NOTE}`;
    // While the run goes on (or may), no second builder in the same folder: no button.
    return [{ key: `${repo}:runner`, repo: p?.repo ?? repo, who: 'runner' as const, phase: over ? ('ended' as const) : phase === 'stale' ? ('quiet' as const) : ('running' as const), pieces, said, ...(left ? { goOn: { label: FINISH_LABEL, copy: left.say }, nothingLeft: false } : goOn(data, p, over && pieces.some((x) => x.kind === 'stopped'))) }];
  });
}

/** Every chat's chain that still shows, in the page's project order. */
export const chainStrips = (data: Data, now = new Date()): Strip[] => data.projects.flatMap((p) => chainStrip(data, p, now) ?? []);
/** A repo's strips: its chat's chain, then the runner's. */
export const stripsOf = (data: Data, repo: string, now = new Date()): Strip[] => [...chainStrips(data, now), ...runnerStrips(data, now)].filter((s) => s.repo === repo);
