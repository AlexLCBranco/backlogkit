// BL-68 / BL-69: what the items of a Run list line (or a Runner page line) are, for the small box that opens when the
// mouse rests on it. Read from the lists the page has already loaded: no request, and no invented text.
import type { Data } from './types';

export interface ItemInfo {
  id: string;
  /** "AL-1 — First of A", "AL-1 — built already", "AL-1 — not in the plan any more". */
  head: string;
  /** planned: its "In short" sentence, "—" when it has none; built: its title from BUILT.md; gone: null. */
  text: string | null;
  state: 'planned' | 'built' | 'gone' | 'unread';
}

/**
 * One entry per ID, in build order: the ones built already first, then the plan's in the file's order, then the ones
 * that are in neither list. `ids` may name an ID twice (the saved line's and today's): it shows once.
 */
export function itemInfos(data: Data, repo: string, ids: string[]): ItemInfo[] {
  const all = [...new Set(ids)];
  const p = data.projects.find((x) => x.repo.toLowerCase() === repo.toLowerCase());
  if (!p || p.error || p.parseError) return all.map((id) => ({ id, head: `${id} — can't read ${repo}'s lists right now`, text: null, state: 'unread' }));
  const built = p.built.flatMap((d) => d.items);
  const planned = p.planned.flatMap((s) => s.items);
  const out: { info: ItemInfo; order: number }[] = all.map((id) => {
    const b = built.find((i) => i.id === id);
    if (b) return { info: { id, head: `${id} — built already`, text: b.title.replace(/\s*\(v[\d.]+\)\s*$/, '') || null, state: 'built' }, order: -1 };
    const at = planned.findIndex((i) => i.id === id);
    if (at < 0) return { info: { id, head: `${id} — not in the plan any more`, text: null, state: 'gone' }, order: Infinity };
    return { info: { id, head: `${id} — ${planned[at]!.title}`, text: planned[at]!.short || '—', state: 'planned' }, order: at };
  });
  return out.sort((a, b) => (a.order === b.order ? 0 : a.order - b.order)).map((x) => x.info);
}
