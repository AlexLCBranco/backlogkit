// BL-39: a word search answers "is it planned or built?" in one line per matching item, above the lanes. Pure
// functions; the box is in App.tsx (AnswerBox).
import { batchesOf, batchPlaces } from './batches';
import { WHY_GROUPS, type BoardIdea, type BoardItem } from './board';
import { asksOwner, blockedIds } from './waits';

/** At most this many lines; the rest are in the lanes below. */
export const ANSWER_MAX = 8;

export interface AnswerLine {
  key: string;
  /** null = an unassigned idea. */
  repo: string | null;
  /** The item's one-sentence summary, else its title (built: without the version); an idea's text. */
  text: string;
  /** The state, in plain words: "Built 21 Nov (v0.87.0)", "Planned · Batch A, next session", … */
  state: string;
  /** What to search to open the item's card ("demo DM-2"); null when it has no ID. */
  code: string | null;
  /** The item's place in the lanes below (no ID: the line scrolls there). */
  selectKey: string | null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-11-21" → "21 Nov". */
export const shortDate = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number) as [number, number, number];
  return `${d} ${MONTHS[m - 1] ?? '?'}`;
};

/** "Next session" → "next session", "2nd" → "2nd session". */
const sessionWords = (place: string) => (place === 'Next session' ? 'next session' : `${place} session`);

/** A planned item's state. `all` is every board item (not only the matching ones), so batch places stay right. */
export function plannedState(i: BoardItem, all: BoardItem[]): string {
  if (i.section === 'held') return 'Waiting for your OK';
  if (i.blocked && !i.readyAgain) {
    const open = (i.waits?.refs ?? []).filter((r) => r.state !== 'shipped').map((r) => r.id);
    if (asksOwner(i.blockedNote?.text) || !blockedIds(i.blockedNote?.text, i.id).length || !open.length) return 'Planned · needs your answer';
    return `Planned · waiting for ${open.join(', ')}`;
  }
  if (!i.batch) return 'Planned · not in a batch';
  const batches = batchesOf(all.filter((x) => x.repo === i.repo && x.section === 'ready'));
  const b = batches.find((x) => x.items.some((m) => m.key === i.key));
  const place = b && batchPlaces(batches).get(b.key);
  return `Planned · Batch ${i.batch}${place ? `, ${sessionWords(place)}` : ''}`;
}

const why = (i: BoardIdea) => {
  if (i.repo === null) return 'Idea only, no project yet';
  const g = WHY_GROUPS.find((w) => w.key === (i.idea.why ?? 'none'));
  return `Idea only, not planned (${!g || g.key === 'none' ? 'no reason yet' : g.label.toLowerCase()})`;
};

const codeOf = (repo: string | null, id: string | null) => (id ? (repo ? `${repo} ${id}` : id) : null);

/** Every matching item as a line, in this order: planned, waiting for your OK, built (newest first), ideas. */
export function answerLines(items: BoardItem[], ideas: BoardIdea[], all: BoardItem[]): AnswerLine[] {
  const line = (i: BoardItem, state: string): AnswerLine => ({
    key: i.key,
    repo: i.repo,
    text: i.lane === 'done' ? i.title.replace(/\s*\(v\d[^)]*\).*$/, '') : (i.short ?? i.title),
    state,
    code: codeOf(i.repo, i.id),
    selectKey: i.key,
  });
  const planned = items.filter((i) => i.section === 'ready').map((i) => line(i, plannedState(i, all)));
  const held = items.filter((i) => i.section === 'held').map((i) => line(i, 'Waiting for your OK'));
  const built = items
    .filter((i) => i.lane === 'done')
    .map((i) => line(i, `Built ${shortDate(i.date!)}${i.version ? ` (v${i.version})` : ''}`));
  const idea = ideas.map((i) => ({ key: i.key, repo: i.repo, text: i.idea.text, state: why(i), code: codeOf(i.repo, i.idea.id), selectKey: null }));
  return [...planned, ...held, ...built, ...idea];
}

/** The line when nothing matches. */
export const nothingText = (q: string) => `Nothing matches "${q.trim()}". It is not planned, built or in the ideas of any project.`;
/** Under the first 8 lines: "and 12 more below". */
export const moreText = (n: number) => `and ${n} more below`;
