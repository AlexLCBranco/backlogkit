// @vitest-environment jsdom
// BL-45: Home's "Will be built next": every item ready to build, in Build order's order, following the project chips.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { View } from '../src/App';
import { parseHash } from '../src/nav';
import { buildOrder, nextUpItems } from '../src/order';
import { rowsThatFit } from '../src/NextUp';
import type { Data } from '../src/types';
import { orderData } from './order-fixtures';

let data: Data;
beforeAll(async () => {
  data = await orderData();
});
afterEach(cleanup);

const show = (hash: string) => render(<View data={data} nav={parseHash(hash)} go={() => {}} />);
const rowIds = (rows: HTMLElement[]) => rows.map((r) => `${r.dataset.repo}:${r.dataset.id}`);

describe('nextUpItems', () => {
  it('is Build order’s first round, in the same order: only items that wait for nothing unbuilt', () => {
    const items = nextUpItems(data, []);
    expect(items.map((i) => i.key)).toEqual(buildOrder(data).rounds[0]!.map((i) => i.key));
    expect(items.map((i) => i.id)).toContain('BE-5'); // what it waited for has shipped
    expect(items.map((i) => i.id)).not.toContain('AL-2'); // waits for AL-1, not built yet
    expect(items.every((i) => i.section === 'ready' && i.after.length === 0)).toBe(true);
  });
  it('follows the project chips', () => {
    const items = nextUpItems(data, ['beta']);
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((i) => i.repo === 'beta')).toBe(true);
    expect(items.map((i) => i.key)).toEqual(nextUpItems(data, []).filter((i) => i.repo === 'beta').map((i) => i.key));
  });
});

describe('rowsThatFit', () => {
  it('shows every row when they fit, else as many as fit with room for "+ n more", never fewer than one', () => {
    expect(rowsThatFit(9, 400, 28)).toBe(9);
    expect(rowsThatFit(20, 400, 28)).toBe(13); // (400 - 34) / 28
    expect(rowsThatFit(20, 10, 28)).toBe(1);
    expect(rowsThatFit(5, 0, 0)).toBe(5); // not measured yet
  });
});

describe('Home', () => {
  it('lists them under "Your turn", above the numbers, in the Build order page’s order', () => {
    show('#/');
    const box = screen.getByTestId('next-up');
    expect(within(box).getByRole('heading').textContent).toContain('Will be built next');
    const home = rowIds(within(box).getAllByTestId('next-up-row'));
    expect(screen.getByTestId('your-turn').compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(box.compareDocumentPosition(screen.getByTestId('strip')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();
    show('#/order');
    const round1 = screen.getAllByTestId('order-round')[0]!;
    expect(home).toEqual(rowIds(within(round1).getAllByTestId('order-row')));
  });
  it('a row shows project, ID (a link to the item), title and batch', () => {
    show('#/');
    const row = within(screen.getByTestId('next-up')).getAllByTestId('next-up-row').find((r) => r.dataset.id === 'BE-5')!;
    expect(within(row).getByTestId('repo-label').textContent).toBe('beta');
    expect(within(row).getByTestId('next-up-id').getAttribute('href')).toContain('BE-5');
    expect(row.querySelector('.batch-tag')).not.toBeNull();
  });
  it('is not shown while searching', () => {
    show('#/?q=alpha');
    expect(screen.queryByTestId('next-up')).toBeNull();
  });
  it('"Answer these" with nothing to answer is one short line; the help sentences are ⓘ hovers', () => {
    show('#/');
    const turn = screen.getByTestId('your-turn');
    expect(turn.querySelector('.sessions-help')).toBeNull();
    for (const i of within(turn).getAllByTestId('info')) expect(i.title.length).toBeGreaterThan(20);
  });
});
