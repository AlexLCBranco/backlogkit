// BL-91: what does not fit in a page at the window's size (the rules: calendarkit's docs/NARROW.md), read from the boxes on
// screen: a page wider than the window, text cut without "…", text over other text, a box or a control past the window's
// side, a row that scrolls sideways, a header with two controls on each other. Each problem is one plain line.
import type { Page } from '@playwright/test';

export const misfits = (page: Page, headMax = 93) =>
  page.evaluate((headMax) => {
    const out = new Set<string>();
    const W = document.documentElement.clientWidth;
    const SLACK = 2;
    // what lies over the page by design; text is compared only with text in the same layer
    const LAYERS = '.nv-go-shade, .nv-crumb-menu, .batch-menu, .owner-form, .notice, .selbar, .nv-header, .site-version';
    const name = (el: Element) => `${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').split(' ').slice(0, 2).join('.')} "${(el.textContent ?? '').trim().slice(0, 40)}"`;
    const wide = document.scrollingElement!.scrollWidth - W;
    if (wide > 1) out.add(`the page scrolls sideways by ${wide}px`);
    const hidden = (el: Element) => !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || !!el.closest('svg, [hidden], option, style');
    // the part of an element its scrolling and clipping parents let through
    type Clip = { l: number; t: number; r: number; b: number };
    const clips = new Map<Element, Clip>(); // each box once: a page has thousands of texts in the same few boxes
    const clip = (el: Element | null): Clip => {
      if (!el || el === document.body || el === document.documentElement) return { l: -1e9, t: -1e9, r: 1e9, b: 1e9 };
      const known = clips.get(el);
      if (known) return known;
      const s = getComputedStyle(el);
      const c = { ...clip(s.position === 'fixed' ? null : el.parentElement) };
      const r = el.getBoundingClientRect();
      if (s.overflowX !== 'visible') Object.assign(c, { l: Math.max(c.l, r.left), r: Math.min(c.r, r.right) });
      if (s.overflowY !== 'visible') Object.assign(c, { t: Math.max(c.t, r.top), b: Math.min(c.b, r.bottom) });
      clips.set(el, c);
      return c;
    };
    // "…" belongs to the box that cuts, which can be a parent of the one with the text
    const dotted = (el: Element | null) => {
      for (let p = el; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).textOverflow === 'ellipsis') return true;
      return false;
    };
    const texts: { el: Element; l: number; t: number; r: number; b: number; layer: Element | null }[] = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement!;
      if (!n.textContent!.trim() || hidden(el)) continue;
      const c = clip(el);
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        if (r.width < 1) continue;
        const box = { el, l: Math.max(r.left, c.l), t: Math.max(r.top, c.t), r: Math.min(r.right, c.r), b: Math.min(r.bottom, c.b), layer: el.closest(LAYERS) };
        if (box.r - box.l < 1 || box.b - box.t < 1) {
          if (r.right > c.r && box.r - box.l < 1 && r.top < c.b && r.bottom > c.t && !dotted(el)) out.add(`pushed out of sight: ${name(el)}`);
          continue;
        }
        if ((r.right > c.r + SLACK || r.left < c.l - SLACK) && !dotted(el)) out.add(`cut: ${name(el)}`);
        if (box.r > W + 1 || box.l < -1) out.add(`past the window's side: ${name(el)}`);
        const lead = (box.b - box.t) * 0.2; // the letters are lower than their line
        texts.push({ ...box, t: box.t + lead, b: box.b - lead });
      }
    }
    texts.sort((a, b) => a.t - b.t);
    texts.forEach((a, i) => {
      for (let j = i + 1; j < texts.length && texts[j]!.t < a.b; j++) {
        const b = texts[j]!;
        if (a.layer !== b.layer || a.el === b.el) continue;
        if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > SLACK && Math.min(a.b, b.b) - Math.max(a.t, b.t) > SLACK) out.add(`text over text: ${name(a.el)} and ${name(b.el)}`);
      }
    });
    for (const el of document.querySelectorAll('body *')) {
      if (el.clientWidth && el.scrollWidth > el.clientWidth + SLACK && /auto|scroll/.test(getComputedStyle(el).overflowX) && !hidden(el) && !el.matches('input, textarea')) out.add(`scrolls sideways: ${name(el)}`);
    }
    const controls = [...document.querySelectorAll('button, a, input, select, textarea, summary')].filter((e) => !hidden(e)).map((e) => ({ e, r: e.getBoundingClientRect(), c: clip(e), layer: e.closest(LAYERS) }));
    for (const { e, r, c } of controls) {
      if (!r.width) continue;
      if (r.right > W + 1 || r.left < -1) out.add(`control out of reach: ${name(e)}`);
      else if (r.left >= c.r - 1 && !dotted(e)) out.add(`control cut away: ${name(e)}`);
    }
    controls.forEach((a, i) => {
      for (const b of controls.slice(i + 1)) {
        if (b.r.top >= a.r.bottom || b.r.bottom <= a.r.top || a.layer !== b.layer || a.e.contains(b.e) || b.e.contains(a.e) || getComputedStyle(a.e).display === 'inline' || getComputedStyle(b.e).display === 'inline') continue;
        if (Math.min(a.r.right, b.r.right, a.c.r, b.c.r) - Math.max(a.r.left, b.r.left) > 1 && Math.min(a.r.bottom, b.r.bottom, a.c.b, b.c.b) - Math.max(a.r.top, b.r.top) > 1) out.add(`controls on each other: ${name(a.e)} and ${name(b.e)}`);
      }
    });
    const height = document.querySelector('.nv-header')!.getBoundingClientRect().height;
    if (height > headMax) out.add(`the header is ${height}px high, more than two lines`);
    return [...out];
  }, headMax);
