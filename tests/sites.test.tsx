// @vitest-environment jsdom
// BL-60: SITES.md (a repo's private and public sites) on the project card, the "Sites:" chips on items, and the
// Going public box's link to the card.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { parseSites, parseSitesLine } from '../lib/sites.mjs';
import { loadAll } from '../lib/github.mjs';
import { View } from '../src/App';
import { sitesChip } from '../src/board';
import { parseHash } from '../src/nav';
import type { Data } from '../src/types';
import { mockGithub, projectsJson } from './fixtures';

const FULL = [
  'Private: https://rotationkit.vercel.app',
  'Public: https://rotation.example.com',
  '',
  '## Only on the private site',
  '- the owner password box',
  '- the run list',
  '',
  '## Only on the public site',
  '- the sign-up page',
  '',
].join('\n');
const NOT_LIVE = 'Private: https://mine.vercel.app\nPublic: not live yet\n\n## Only on the private site\n- every list\n\n## Only on the public site\n- nothing\n';

describe('parseSites (BL-60)', () => {
  it('reads a full file: both links and both lists', () => {
    expect(parseSites(FULL)).toEqual({
      private: 'https://rotationkit.vercel.app',
      public: 'https://rotation.example.com',
      privateOnly: ['the owner password box', 'the run list'],
      publicOnly: ['the sign-up page'],
      different: null, // BL-82: no such heading in this file
      ids: {}, // BL-88: no line with an id
      error: null,
    });
  });

  it('"not live yet" → no link; "- nothing" → an empty list; Windows line endings are fine', () => {
    const s = parseSites(NOT_LIVE.replace(/\n/g, '\r\n'))!;
    expect(s).toEqual({ private: 'https://mine.vercel.app', public: null, privateOnly: ['every list'], publicOnly: [], different: null, ids: {}, error: null });
    expect(parseSites('Private: "not live yet"\nPublic: Not live yet\n## Only on the private site\n- nothing\n## Only on the public site\n- nothing')).toMatchObject({ private: null, public: null, error: null });
  });

  it('a broken file says which line, never a guess', () => {
    expect(parseSites('# Sites\nPrivate: https://a.app\n')!.error!.line).toBe(1);
    expect(parseSites('Private: https://a.app\nPublic: soon\n')!.error!.line).toBe(2);
    expect(parseSites('Private: https://a.app\nPublic: not live yet\n\n## Only on the private site\nloose words\n')!.error!.line).toBe(5);
    expect(parseSites('Private: https://a.app\nPublic: not live yet\n## Somewhere else\n- x\n')!.error!.line).toBe(3);
    expect(parseSites('Private: https://a.app\nPublic: not live yet\n## Only on the private site\n- x\n')!.error).toEqual({ line: 5, why: 'the "## Only on the public site" heading is missing' });
  });

  it('no file → null', () => {
    expect(parseSites(null)).toBeNull();
  });
});

describe('the "Sites:" line and its chip (BL-60)', () => {
  it('reads both / private only / public only; other words are "bad"; no line → null', () => {
    expect(parseSitesLine('x\n**Sites:** both\ny')).toBe('both');
    expect(parseSitesLine('**Sites:** private only')).toBe('private');
    expect(parseSitesLine('**Sites:** Public only.')).toBe('public');
    expect(parseSitesLine('**Sites:** everywhere')).toBe('bad');
    expect(parseSitesLine('nothing here')).toBeNull();
  });

  it('the three chips; "both" and one-site projects get none; "Sites?" only in a repo with a SITES.md', () => {
    expect(sitesChip('**Sites:** private only', true)).toBe('private');
    expect(sitesChip('**Sites:** public only', false)).toBe('public');
    expect(sitesChip('**Sites:** both', true)).toBeNull();
    expect(sitesChip('no line', true)).toBe('missing');
    expect(sitesChip('no line', false)).toBeNull();
    expect(sitesChip('no line', true, false)).toBeNull(); // a built line has no spec
  });
});

const BACKLOG_TWO = `## Ready

### TW-1 — Private thing
**In short:** Only the owner sees it.
**Sites:** private only

### TW-2 — Public thing
**In short:** Everyone sees it.
**Sites:** public only

### TW-3 — Both
**In short:** Both get it.
**Sites:** both

### TW-4 — Says nothing
**In short:** No sites line.
`;
const BACKLOG_ONE = '## Ready\n\n### ON-1 — Lonely\n**In short:** One site only.\n';
const GO = 'Public name: Two\nStatus: soon\n\n## Steps\n\n- [ ] Owner: say go\n';

async function load(): Promise<Data> {
  const repos = ['two', 'one', 'broken'];
  const { fetchImpl } = mockGithub({
    repos: repos.map((name) => ({ name })),
    files: {
      two: { 'FEATURE_BACKLOG.md': BACKLOG_TWO, 'SITES.md': NOT_LIVE, 'GO_PUBLIC.md': GO },
      one: { 'FEATURE_BACKLOG.md': BACKLOG_ONE, 'GO_PUBLIC.md': GO },
      broken: { 'FEATURE_BACKLOG.md': '## Ready\n', 'SITES.md': 'Private: https://b.app\nPublic: later\n' },
    },
    projectsJson: projectsJson(repos.map((repo) => ({ repo, description: null, url: repo === 'one' ? 'https://one.vercel.app' : null, status: 'active', devices: null }))),
  });
  return (await loadAll({ token: 'tok', fetchImpl })) as Data;
}

const show = (data: Data, hash: string, go = () => {}) => render(<View data={data} nav={parseHash(hash)} go={go} now={new Date('2026-12-16T10:00:00Z')} />);
afterEach(cleanup);

describe('the project card (BL-60)', () => {
  it('two sites: a Private link, "not live yet" as grey text, and the private-only fold; no public fold for "nothing"', async () => {
    show(await load(), '#/projects');
    const two = within(screen.getByTestId('card-two'));
    const priv = two.getByTestId('site-private');
    expect(priv.tagName).toBe('A');
    expect(priv.getAttribute('href')).toBe('https://mine.vercel.app');
    expect(priv.textContent).toBe('Private ↗');
    const pub = two.getByTestId('site-public');
    expect(pub.tagName).toBe('SPAN');
    expect(pub.textContent).toBe('Public: not live yet');
    expect(two.getByTestId('private-only').querySelector('summary')!.textContent).toBe('What only the private one has (1)');
    expect(two.getByTestId('private-only').textContent).toContain('every list');
    expect(two.queryByTestId('public-only')).toBeNull();
    expect(two.queryByTestId('site-count')).toBeNull();
  });

  it('no SITES.md: "One site" and its projects.json link, as before', async () => {
    show(await load(), '#/projects');
    const one = within(screen.getByTestId('card-one'));
    expect(one.getByTestId('site-count').textContent).toBe('One site:');
    expect(one.getByTestId('live-link').textContent).toBe('one.vercel.app');
    expect(one.queryByTestId('sites-folds')).toBeNull();
  });

  it('a broken SITES.md says the line', async () => {
    show(await load(), '#/projects');
    expect(within(screen.getByTestId('card-broken')).getByTestId('sites-error').textContent).toBe('(SITES.md could not be read: line 2)');
  });

  it('a public-only list shows its own fold when it has lines', async () => {
    const data = await load();
    data.projects.find((p) => p.repo === 'two')!.sites = parseSites(FULL);
    show(data, '#/projects');
    const two = within(screen.getByTestId('card-two'));
    expect(two.getByTestId('public-only').querySelector('summary')!.textContent).toBe('What only the public one has (1)');
    expect(two.getByTestId('site-public').getAttribute('href')).toBe('https://rotation.example.com');
  });
});

describe('item chips on Home (BL-60)', () => {
  it('Private only, Public only, none for both, "Sites?" for no line in a two-site repo, none in a one-site repo', async () => {
    show(await load(), '#/');
    const chipOf = (id: string) => {
      const item = screen.getAllByTestId('board-item').find((el) => el.querySelector('.id')?.textContent === id)!;
      return item.querySelector('[data-testid="sites-tag"]')?.textContent ?? null;
    };
    expect(chipOf('TW-1')).toBe('Private only');
    expect(chipOf('TW-2')).toBe('Public only');
    expect(chipOf('TW-3')).toBeNull();
    expect(chipOf('TW-4')).toBe('Sites?');
    expect(chipOf('ON-1')).toBeNull();
  });
});

describe('Going public (BL-60)', () => {
  it('each box links to the project card with its private / public list', async () => {
    const go = vi.fn();
    show(await load(), '#/public', go);
    const two = within(screen.getByTestId('gp-two')).getByTestId('gp-sites');
    expect(two.textContent).toBe('Private and public site: what each one has →');
    expect(within(screen.getByTestId('gp-one')).getByTestId('gp-sites').textContent).toBe('One site so far. See it on its card →');
    fireEvent.click(two);
    expect(go).toHaveBeenCalledWith(expect.objectContaining({ page: 'projects' }));
  });
});
