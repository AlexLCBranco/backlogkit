// BL-68 / BL-69: a batch line's text that shows, on hover or keyboard focus, a small box with what its items are.
// The site's own box (a browser tooltip is slow and cuts long text). It is drawn on the page's body at a fixed place,
// so the line keeps its height and the box always stays inside the window. What it says: itemInfo.ts.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Data } from './types';
import { itemInfos } from './itemInfo';

const GAP = 4;
const EDGE = 8;
/** Only one box at a time: a line that opens closes the one before (a line can keep the focus while another is hovered). */
let closeOpen: (() => void) | null = null;

export function ItemsHover({ data, repo, ids, className, testId, children }: { data: Data; repo: string; ids: string[]; className?: string; testId?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const line = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const boxId = useId();
  const close = useRef(() => setOpen(false)).current;
  const show = () => {
    if (closeOpen !== close) closeOpen?.();
    closeOpen = close;
    setOpen(true);
  };

  useEffect(
    () => () => {
      if (closeOpen === close) closeOpen = null;
    },
    [close],
  );

  // Under the line; above it when there is no room below; never outside the window. Placed before it is painted.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      if (!line.current || !box.current) return;
      const l = line.current.getBoundingClientRect();
      const b = box.current.getBoundingClientRect();
      const [w, h] = [document.documentElement.clientWidth, document.documentElement.clientHeight];
      const below = l.bottom + GAP;
      const top = below + b.height <= h - EDGE ? below : l.top - GAP - b.height;
      box.current.style.top = `${Math.max(EDGE, Math.min(top, h - EDGE - b.height))}px`;
      box.current.style.left = `${Math.max(EDGE, Math.min(l.left, w - EDGE - b.width))}px`;
    };
    place();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('keydown', onKey);
    };
  });

  return (
    <>
      <span ref={line} className={`items-line${className ? ` ${className}` : ''}`} data-testid={testId} tabIndex={0} aria-describedby={open ? boxId : undefined} onMouseEnter={show} onMouseLeave={close} onFocus={show} onBlur={close}>
        {children}
      </span>
      {open &&
        createPortal(
          <div ref={box} id={boxId} role="tooltip" className="items-box" data-testid="items-box">
            {itemInfos(data, repo, ids).map((i) => (
              <div key={i.id} className={`items-box-item items-box-${i.state}`} data-testid="items-box-item" data-id={i.id}>
                <b data-testid="items-box-head">{i.head}</b>
                {i.text && <span data-testid="items-box-text">{i.text}</span>}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
