// BL-27: change an item's batch. The owner clicks an item's batch tag and picks another batch, a new batch or "Built
// alone"; it is saved to the repo at once (api/move.ts, action "batch") and the page says what happened, with an Undo
// (owner.tsx, NoticeBar). Dragging a card onto another batch in "Will be built next" does the same (App.tsx).
// Locked (or moves off): the plain tag the page showed before, passed as children.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { BatchChoice } from './batches';
import { useOwner } from './owner';

const items = (n: number) => `${n} ${n === 1 ? 'item' : 'items'}`;

/** What a drag in "Will be built next" carries (one card at a time). */
export let dragged: { repo: string; id: string; batch: string | null } | null = null;
export const setDragged = (d: typeof dragged) => {
  dragged = d;
};

/** The batch to send when `d` is dropped on the batch with letter `letter` (null: the no-letter one); null = no move. */
export function dropBatch(d: typeof dragged, repo: string, letter: string | null): string | null {
  if (!d || d.repo !== repo) return null;
  if (letter) return letter === d.batch ? null : letter;
  return d.batch ? 'none' : null;
}

/** An open menu closes on a click outside it and on Escape. */
export function useCloseMenu(wrap: RefObject<HTMLElement | null>, open: boolean, setOpen: (v: boolean) => void) {
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** BL-91: an open menu that would stick out at the window's right side moves left, so all of it can be clicked. */
export function useInWindow(wrap: RefObject<HTMLElement | null>, open: boolean) {
  useLayoutEffect(() => {
    const menu = open ? wrap.current?.querySelector<HTMLElement>('.batch-menu') : null;
    if (!menu) return;
    const fit = () => {
      menu.style.translate = '';
      const over = menu.getBoundingClientRect().right + 8 - document.documentElement.clientWidth;
      if (over > 0) menu.style.translate = `${-over}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [wrap, open]);
}

export function BatchMenu({ repo, id, current, choices, children }: { repo: string; id: string; current: string | null; choices: BatchChoice[]; children?: ReactNode }) {
  const o = useOwner();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  useCloseMenu(wrap, open, setOpen);
  useInWindow(wrap, open);
  if (!o.unlocked) return <>{children}</>;
  const pick = async (batch: string) => {
    setBusy(true);
    await o.move({ action: 'batch', repo, id, batch }); // the notice at the bottom says what happened
    setBusy(false);
    setOpen(false);
  };
  return (
    <span
      className="batch-menu-wrap"
      ref={wrap}
      data-no-marquee
      onClick={(e) => {
        // inside a card's summary: never open or close the card
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <button
        type="button"
        className={`tag batch-tag batch-menu-button${current ? '' : ' batch-tag-none'}`}
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid="batch-menu-button"
        title={`Pick which chat builds ${id}`}
        disabled={busy}
        onClick={() => setOpen(!open)}
      >
        {busy ? '…' : current ? `Batch ${current}` : 'Pick a batch'} ▾
      </button>
      {open && (
        <div className="batch-menu" role="menu" aria-label={`Batch for ${id}`} data-testid="batch-menu">
          <div className="batch-menu-help">Which chat builds {id}?</div>
          {choices.map((c) => {
            const now = c.letter === current;
            return (
              <button key={c.letter} type="button" role="menuitemradio" aria-checked={now} disabled={busy || now} data-testid="batch-choice" data-batch={c.letter} onClick={() => void pick(c.letter)}>
                <span className="choice-name">
                  Batch {c.letter} · {items(c.items.length)}
                  {now && <span className="choice-now"> · {id} is here now</span>}
                </span>
                <span className="choice-items">{c.items.map((i) => (i.id ? `${i.id} ${i.title}` : i.title)).join(' · ')}</span>
              </button>
            );
          })}
          <button type="button" role="menuitem" disabled={busy} data-testid="batch-choice" data-batch="new" onClick={() => void pick('new')}>
            <span className="choice-name">New batch</span>
            <span className="choice-items">A chat of its own, after the others.</span>
          </button>
          <button type="button" role="menuitemradio" aria-checked={!current} disabled={busy || !current} data-testid="batch-choice" data-batch="none" onClick={() => void pick('none')}>
            <span className="choice-name">On its own (not in a batch){!current && <span className="choice-now"> · {id} is here now</span>}</span>
            <span className="choice-items">A chat builds just this item.</span>
          </button>
        </div>
      )}
    </span>
  );
}
