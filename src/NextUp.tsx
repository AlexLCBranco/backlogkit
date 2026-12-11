// BL-45: "Will be built next" on Home, right under "Your turn": every item that is ready to build, in Build order's
// order, one line each. It shows as many lines as fit in the window (never fewer than one); "+ n more" shows the rest.
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { NavLink, ProjectLabel } from './App';
import { nextUpItems } from './order';
import { Info } from './SessionsToRun';
import type { SortKey } from './sort';
import type { Data } from './types';

export const NEXT_UP_HELP = 'Everything that is ready to build, in the order to build it (the same order as the Build order page). Click an ID to see the whole item.';
/** Room kept free under the list: its "+ n more" line and a small gap. */
const BELOW = 34;

/** How many rows fit: all when they do; else as many as fit with room for "+ n more", at least one. */
export function rowsThatFit(total: number, room: number, rowHeight: number): number {
  if (rowHeight <= 0 || total * rowHeight <= room) return total;
  return Math.max(1, Math.floor((room - BELOW) / rowHeight));
}

export function NextUp({ data, selected, sort }: { data: Data; selected: string[]; sort: SortKey }) {
  const items = useMemo(() => nextUpItems(data, selected), [data, selected]);
  const list = useRef<HTMLOListElement>(null);
  const [fit, setFit] = useState(items.length);
  const [all, setAll] = useState(false);
  useLayoutEffect(() => {
    const measure = () => {
      const el = list.current;
      const row = el?.firstElementChild as HTMLElement | null;
      if (!el || !row) return;
      const top = el.getBoundingClientRect().top + window.scrollY; // where it sits on the page, not on screen
      setFit(rowsThatFit(items.length, window.innerHeight - top - 8, row.getBoundingClientRect().height));
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(document.body);
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [items.length]);
  const shown = all ? items : items.slice(0, Math.max(1, fit));
  return (
    <section className="next-up" id="next-up" data-testid="next-up" data-no-marquee>
      <h2>
        Will be built next <span className="muted count">({items.length})</span>{' '}
        <Info text={NEXT_UP_HELP} />
      </h2>
      {items.length ? (
        <ol className="next-up-list" ref={list}>
          {shown.map((i) => (
            <li key={i.key} className="next-up-row" data-testid="next-up-row" data-repo={i.repo} data-id={i.id ?? ''}>
              <ProjectLabel repo={i.repo} />
              {i.id ? (
                <NavLink className="id" testId="next-up-id" to={{ page: 'board', p: [], q: i.id, sort }}>
                  {i.id}
                </NavLink>
              ) : (
                <span className="id">—</span>
              )}
              <span className="next-up-title" title={i.title}>{i.title}</span>
              {i.batch ? (
                <span className="tag batch-tag" title={`One Claude Code chat builds Batch ${i.batch}`}>Batch {i.batch}</span>
              ) : (
                <span className="tag batch-tag batch-tag-none" title="Nobody picked a batch for this one: it gets its own session">Not in a batch yet</span>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted empty" data-testid="next-up-empty">Nothing is ready to build.</p>
      )}
      {items.length > shown.length && (
        <button type="button" className="linkish next-up-more" data-testid="next-up-more" onClick={() => setAll(true)}>
          + {items.length - shown.length} more
        </button>
      )}
      {all && items.length > fit && (
        <button type="button" className="linkish next-up-more" data-testid="next-up-less" onClick={() => setAll(false)}>
          Show fewer
        </button>
      )}
    </section>
  );
}
