// @vitest-environment jsdom
// BL-44: a dead project shows on no page but the Graveyard; its code still explains itself, pointing there.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { loadAll } from '../lib/github.mjs';
import { View } from '../src/App';
import { Header } from '../src/Header';
import { hrefOf, parseHash, searchEntries, type Nav } from '../src/nav';
import { living, tombCounts } from '../src/graveyard';
import type { Data } from '../src/types';
import { BACKLOG, BUILT, IDEAS, mockGithub, projectsJson } from './fixtures';

// "tomb" has a gap in its numbers (TB-2 is in no list) and items in every list, so any leak would show.
const TOMB = {
  'FEATURE_BACKLOG.md': '# Feature backlog — tomb\n\nItem IDs are TB-1 and up.\n\n## Ready\n\n### TB-1 — Ghost feature\n**In short:** A ghost walks.\n**Batch:** A\n\n### TB-4 — Ghost question\n**In short:** A ghost asks.\nBlocked: should the ghost say boo?\n',
  'BUILT.md': '# Built — tomb\n\n## 2026-11-17\n- TB-3 — Ghost built (v0.9.0)\n',
  'IDEAS.md': '# Ideas — tomb\n\n- I-1 — Ghost idea (2026-11-18)\n',
};

async function load(dead: boolean): Promise<Data> {
  const { fetchImpl } = mockGithub({
    repos: [{ name: 'demo' }, { name: 'tomb' }],
    files: { demo: { 'FEATURE_BACKLOG.md': BACKLOG, 'BUILT.md': BUILT, 'IDEAS.md': IDEAS }, tomb: TOMB },
    projectsJson: projectsJson([
      { repo: 'demo', description: 'Demo app', url: null, status: 'active', devices: null },
      dead
        ? { repo: 'tomb', description: 'Haunted app', url: null, status: 'dead', devices: null, killedBy: 'The ghost season ended.', diedOn: '2026-12-09' }
        : { repo: 'tomb', description: 'Haunted app', url: null, status: 'active', devices: null },
    ]),
  });
  return (await loadAll({ token: 'tok', fetchImpl })) as Data;
}

let dead: Data;
let alive: Data;
beforeAll(async () => {
  [dead, alive] = await Promise.all([load(true), load(false)]);
});
afterEach(cleanup);

function Harness({ d, hash }: { d: Data; hash: string }) {
  const [nav, setNav] = useState<Nav>(() => parseHash(hash));
  return <View data={d} nav={nav} go={(n) => setNav(parseHash(hrefOf(n)))} now={new Date(2026, 10, 19, 12)} />;
}
const show = (d: Data, hash: string) => render(<Harness d={d} hash={hash} />);

const PAGES = ['#/', '#/projects', '#/ideas', '#/built', '#/order'];

describe('a dead project leaves every page (BL-44)', () => {
  it('alive, "tomb" is on every page (so the next test proves something)', () => {
    for (const h of PAGES) {
      show(alive, h);
      expect(document.body.textContent, h).toMatch(/tomb|Ghost/);
      cleanup();
    }
  });
  it('dead, nothing of it is on Home, Projects, Ideas, Built or Build order', () => {
    for (const h of PAGES) {
      show(dead, h);
      expect(document.body.textContent, h).not.toMatch(/tomb|Ghost|TB-/);
      expect(document.body.textContent, h).toMatch(/demo|DM-/); // the page did render
      cleanup();
    }
  });
  it('the project chips, the header and Go anywhere never name it', () => {
    show(dead, '#/?p=tomb');
    expect(screen.getByTestId('page-rows').textContent).not.toContain('tomb');
    cleanup();
    const nav = parseHash('#/');
    render(<Header nav={nav} data={living(dead)} history={{ onBack() {}, onForward() {} }} go={() => {}} end={null} />);
    expect(screen.getByTestId('where-graveyard').textContent).toBe('Graveyard');
    expect([...screen.getByTestId('where-tabs').querySelectorAll('a')].at(-1)!.getAttribute('data-testid')).toBe('where-graveyard'); // last tab
    const labels = searchEntries(nav, living(dead), ['demo']).map((e) => `${e.label} ${e.kind}`).join('\n');
    expect(labels).not.toMatch(/tomb|TB-/);
    expect(labels).toContain('Graveyard');
  });
});

describe('the Graveyard page (BL-44)', () => {
  it('one tombstone: name, what killed it, when, description and counts', () => {
    show(dead, '#/graveyard');
    const t = screen.getByTestId('tomb-tomb');
    expect(within(t).getByTestId('tomb-killed').textContent).toBe('Killed by: The ghost season ended.');
    expect(within(t).getByTestId('tomb-died').textContent).toBe('Died: 2026-12-09');
    expect(within(t).getByTestId('tomb-desc').textContent).toBe('Haunted app');
    expect(within(t).getByTestId('tomb-counts').textContent).toBe('2 planned, 1 built, 1 idea. None will be built.');
    expect(t.textContent).toContain('🪦');
    expect(screen.queryByTestId('tomb-demo')).toBeNull();
    expect(screen.queryByTestId('page-rows')?.querySelector('[data-testid="what-projects"]') ?? null).toBeNull();
  });
  it('clicking it opens its lists, read only: no buttons, no menus', () => {
    show(dead, '#/graveyard');
    expect(screen.queryByTestId('tomb-lists')).toBeNull();
    fireEvent.click(screen.getByTestId('tomb-open'));
    const lists = screen.getByTestId('tomb-lists');
    expect(within(lists).getAllByTestId('tomb-planned').map((l) => l.textContent)).toEqual(['TB-1 Ghost featureA ghost walks.', 'TB-4 Ghost questionA ghost asks.']);
    expect(within(lists).getAllByTestId('tomb-built').map((l) => l.textContent)).toEqual(['TB-3 Ghost built (v0.9.0) 2026-11-17']);
    expect(within(lists).getAllByTestId('tomb-idea').map((l) => l.textContent)).toEqual(['I-1 Ghost idea']);
    expect(lists.querySelectorAll('button, select, input, textarea')).toHaveLength(0);
    fireEvent.click(screen.getByTestId('tomb-open'));
    expect(screen.queryByTestId('tomb-lists')).toBeNull();
  });
  it('a missing field is a dash', () => {
    const p = { ...dead.projects.find((x) => x.repo === 'tomb')!, killedBy: null, diedOn: undefined, description: null };
    show({ ...dead, projects: [p] }, '#/graveyard');
    expect(screen.getByTestId('tomb-killed').textContent).toBe('Killed by: —');
    expect(screen.getByTestId('tomb-died').textContent).toBe('Died: —');
    expect(screen.getByTestId('tomb-desc').textContent).toBe('—');
  });
  it('nobody dead: "Nobody has died yet."', () => {
    show(alive, '#/graveyard');
    expect(screen.getByTestId('graveyard-empty').textContent).toBe('Nobody has died yet.');
  });
  it('counts say "ideas" for more than one', () => {
    const p = dead.projects.find((x) => x.repo === 'tomb')!;
    expect(tombCounts({ ...p, ideas: [...p.ideas, ...p.ideas] })).toBe('2 planned, 1 built, 2 ideas. None will be built.');
  });
});

describe('searching a dead project\'s code (BL-44)', () => {
  it('shows the code box with one line pointing to the Graveyard, and no other result', () => {
    show(dead, '#/?q=TB-1');
    const box = screen.getByTestId('code-box');
    expect(within(box).getByTestId('code-title').textContent).toBe('Ghost feature');
    expect(within(box).getByTestId('code-repo').textContent).toBe('tomb');
    const line = within(box).getByTestId('code-graveyard');
    expect(line.textContent).toBe('🪦 tomb is in the Graveyard.');
    expect(line.querySelector('a')!.getAttribute('href')).toBe('#/graveyard');
    expect(screen.queryAllByTestId('board-item')).toHaveLength(0);
    expect(screen.queryByTestId('answer-box')).toBeNull();
  });
  it('a code a living project also has (I-1) shows only the living one', () => {
    show(dead, '#/?q=I-1');
    const repos = screen.getAllByTestId('code-repo').map((r) => r.textContent);
    expect(repos).not.toContain('tomb');
    expect(screen.queryByTestId('code-graveyard')).toBeNull();
  });
  it('alive, the same code has no Graveyard line', () => {
    show(alive, '#/?q=TB-1');
    expect(screen.queryByTestId('code-graveyard')).toBeNull();
  });
});

describe('#/graveyard is an address of its own (BL-44)', () => {
  it('round-trips and drops project chips', () => {
    expect(parseHash('#/graveyard?p=demo')).toMatchObject({ page: 'graveyard', p: [] });
    expect(hrefOf(parseHash('#/graveyard'))).toBe('#/graveyard');
  });
});
