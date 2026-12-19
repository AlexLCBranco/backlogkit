// BL-73: the "i" button after a batch line's text, and the panel it opens right under that line with what its items
// are. The panel is part of the list, so the lines below move down and nothing is covered. Hovering opens nothing.
// Used by the Run list and the Runner page; what the panel says: itemInfo.ts.
import { useEffect, useState } from 'react';
import type { Data } from './types';
import { itemInfos } from './itemInfo';

export const ITEMS_BUTTON = 'What is in this batch';

/** Which line of a list has its panel open (one at a time; null: none). Escape closes it. */
export function useOpenItems() {
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  return { open, toggle: (key: string) => setOpen((was) => (was === key ? null : key)), close: () => setOpen(null) };
}

export function ItemsButton({ open, toggle, panelId }: { open: boolean; toggle: () => void; panelId: string }) {
  return <button type="button" className="items-btn" data-testid="items-btn" aria-label={ITEMS_BUTTON} aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={toggle} />;
}

export function ItemsPanel({ data, repo, ids, id }: { data: Data; repo: string; ids: string[]; id: string }) {
  return (
    <div id={id} className="items-box" data-testid="items-box">
      {itemInfos(data, repo, ids).map((i) => (
        <div key={i.id} className="items-box-item" data-testid="items-box-item" data-id={i.id}>
          <b data-testid="items-box-head">{i.head}</b>
          {i.text && <span data-testid="items-box-text">{i.text}</span>}
        </div>
      ))}
    </div>
  );
}
