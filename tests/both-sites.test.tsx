// @vitest-environment jsdom
// BL-82: the "Public vs private" page: SITES.md's third list, the versions behind, the version reader, and the page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { parseBuiltDays } from '../lib/lists.mjs';
import { addSiteChange } from '../lib/moves.mjs';
import { parseSites } from '../lib/sites.mjs';
import { VERSION_TTL_MS, loadVersions, readVersion, versionReader, versionUrl } from '../lib/versions.mjs';
import { View } from '../src/App';
import { ASK, askedOf, asksFor, compareVersions, filterRows, groupOf, rowGroups, siteGap, siteRows, splitDifferent, versionsBetween } from '../src/bothSites';
import { hrefOf, parseHash, whereTarget } from '../src/nav';
import { saveShow } from '../src/siteFilter';
import { mockGithub } from './fixtures';
import type { Sites } from '../src/types';
import { CK_BUILT, CK_IDEAS, CK_SITES, PRIVATE_URL, PUBLIC_URL, THREE_LISTS, TWO_LISTS, bothData } from './both-sites-fixtures';

const built = parseBuiltDays(CK_BUILT);
const both = { private: PRIVATE_URL, public: PUBLIC_URL };
const text = (v: Parameters<typeof siteGap>[1], sites: Parameters<typeof siteGap>[0] = both) => siteGap(sites, v, built).map((g) => `${g.kind}: ${g.text}`);

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('SITES.md with and without "## Different on each site"', () => {
  it('with it: its lines; "- nothing" → an empty list', () => {
    expect(parseSites(THREE_LISTS)).toMatchObject({ error: null, privateOnly: ['The Slate', 'The travel map'], publicOnly: [], different: ['The team calendar: small squares on the public one'] });
    expect(parseSites(`${TWO_LISTS}\n## Different on each site\n- nothing\n`)).toMatchObject({ error: null, different: [] });
  });
  it('without it: still fine, and null (not written), never an empty list', () => {
    expect(parseSites(TWO_LISTS)).toMatchObject({ error: null, different: null });
  });
  it('the other two headings are still needed', () => {
    expect(parseSites('Private: https://a.app\nPublic: not live yet\n## Different on each site\n- x\n')!.error).toBeTruthy();
  });
});

describe('how far behind the public site is', () => {
  it('counts the versions in the saved BUILT.md after the public one, up to the private one, each once', () => {
    expect(versionsBetween(built, '1.181.0', '1.218.2')).toBe(57);
    expect(versionsBetween(built, '1.218.1', '1.218.2')).toBe(1);
    expect(text({ private: '1.218.2', public: '1.181.0' })).toEqual(['behind: public is 57 versions behind']);
    expect(text({ private: '1.218.2', public: '1.218.1' })).toEqual(['behind: public is 1 version behind']);
  });
  it('compares numbers, not letters', () => {
    expect(compareVersions('1.99.0', '1.181.0')).toBeLessThan(0);
  });
  it('the same version', () => {
    expect(text({ private: '1.218.2', public: '1.218.2' })).toEqual(['same: same version']);
  });
  it('a site that does not answer is said, never guessed', () => {
    expect(text({ private: '1.218.2', public: null })).toEqual(["unread: could not read the public site's version"]);
    expect(text({ private: null, public: null })).toHaveLength(2);
  });
  it('a site that is not live has nothing to compare; still reading says nothing', () => {
    expect(text({ private: '1.0.0', public: null }, { ...both, public: null })).toEqual([]);
    expect(text(undefined)).toEqual([]);
  });
  it('behind, but the built list names no version between: no number is made up', () => {
    expect(siteGap(both, { private: '1.2.0', public: '1.1.0' }, [])).toEqual([{ kind: 'behind', text: 'public is behind (its built list does not say by how many versions)' }]);
  });
  it('public newer than private', () => {
    expect(text({ private: '1.0.0', public: '1.1.0' })).toEqual(['ahead: public is newer than private']);
  });
});

describe('reading the versions on the server', () => {
  const json = (v: unknown) => (async () => new Response(JSON.stringify(v))) as unknown as typeof fetch;
  it("asks <site>/version.json", () => {
    expect(versionUrl('https://a.app')).toBe('https://a.app/version.json');
    expect(versionUrl('https://a.app/calendar/?x=1')).toBe('https://a.app/calendar/version.json');
  });
  it('reads the version; an error, a web page or odd words → null', async () => {
    expect(await readVersion('https://a.app', json({ version: '1.2.3' }))).toBe('1.2.3');
    expect(await readVersion('https://a.app', json({ version: 'soon' }))).toBeNull();
    expect(await readVersion('https://a.app', (async () => new Response('<!doctype html>')) as unknown as typeof fetch)).toBeNull();
    expect(await readVersion('https://a.app', (async () => new Response('{"version":"1.2.3"}', { status: 500 })) as unknown as typeof fetch)).toBeNull();
    expect(await readVersion('https://[', json({}))).toBeNull();
    expect(await readVersion('https://a.app', (async () => { throw new Error('down'); }) as unknown as typeof fetch)).toBeNull();
  });
  it('one request per site for 10 minutes, failed ones too', async () => {
    let t = 0;
    const fetchImpl = vi.fn(async (u: string) => new Response(u.includes('bad') ? 'x' : '{"version":"1.0.0"}'));
    const read = versionReader({ fetchImpl: fetchImpl as unknown as typeof fetch, now: () => t });
    await Promise.all([read('https://a.app'), read('https://a.app'), read('https://bad.app')]);
    t = VERSION_TTL_MS - 1;
    expect(await read('https://a.app')).toBe('1.0.0');
    expect(await read('https://bad.app')).toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    t = VERSION_TTL_MS;
    await read('https://a.app');
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
  const github = () => mockGithub({ repos: [{ name: 'calendarkit' }, { name: 'one' }, { name: 'half' }], files: { calendarkit: { 'SITES.md': THREE_LISTS }, half: { 'SITES.md': 'Private: https://half.example.com\nPublic: not live yet\n## Only on the private site\n- nothing\n## Only on the public site\n- nothing\n' } } });
  it('asks only the live sites that a SITES.md names', async () => {
    const read = vi.fn(async (s: string) => (s === PUBLIC_URL ? '1.181.0' : '1.218.2'));
    expect(await loadVersions({ token: 't', fetchImpl: github().fetchImpl, read })).toEqual({ calendarkit: { private: '1.218.2', public: '1.181.0' }, half: { private: '1.218.2', public: null } });
    expect(read).toHaveBeenCalledTimes(3);
  });
  it('/api/versions: cached 10 minutes, the token goes to GitHub only and is never sent out', async () => {
    vi.resetModules();
    vi.stubEnv('GITHUB_TOKEN', 'SECRET_never_leaks');
    const gh = github();
    const asked: { url: string; headers: string }[] = [];
    vi.stubGlobal('fetch', (async (u: string, init?: RequestInit) => {
      if (String(u).includes('github')) return gh.fetchImpl(u, init);
      asked.push({ url: String(u), headers: JSON.stringify(init?.headers) });
      return new Response('{"version":"2.0.0"}');
    }) as typeof fetch);
    const { GET } = await import('../api/versions');
    const r = await GET();
    expect(r.headers.get('cache-control')).toContain('s-maxage=600');
    const body = await r.text();
    expect(JSON.parse(body).versions.calendarkit).toEqual({ private: '2.0.0', public: '2.0.0' });
    expect(body + JSON.stringify(asked)).not.toContain('SECRET');
    await GET();
    expect(asked).toHaveLength(3);
  });
  it('/api/versions: GitHub down → an error that is not kept, without the token', async () => {
    vi.resetModules();
    vi.stubEnv('GITHUB_TOKEN', 'SECRET_never_leaks');
    vi.stubGlobal('fetch', (async () => { throw new Error('boom SECRET_never_leaks'); }) as typeof fetch);
    const { GET } = await import('../api/versions');
    const r = await GET();
    expect(r.status).toBe(502);
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(await r.text()).toBe('{"error":"boom ***"}');
  });
});

describe('"change this": the words as an idea (addSiteChange)', () => {
  const base = { backlog: null, built: null, repo: 'demo', list: 'Only on the private site', line: 'The Slate', words: ' show it\nto all [why: never] ', date: '2026-12-26' };
  it('the next free I ID, also past one that left the list; the line quoted; one line; no reason tag of its own', () => {
    const { id, ideas } = addSiteChange({ ...base, ideasText: '# Ideas\n\n- I-1 — a (2026-11-01)\n', backlog: 'From I-7' });
    expect(id).toBe('I-8');
    expect(ideas).toBe('# Ideas\n\n- I-1 — a (2026-11-01)\n- I-8 — Public vs private, "Only on the private site": "The Slate" → show it to all (2026-12-26)\n');
  });
  it('keeps Windows line endings; takes "None yet." away; makes a missing file', () => {
    expect(addSiteChange({ ...base, ideasText: '# Ideas\r\n\r\nNone yet.\r\n' }).ideas).toMatch(/^# Ideas\r\n\r\n- I-1 — [^\n]*\r\n$/);
    expect(addSiteChange({ ...base, ideasText: null }).ideas).toMatch(/^# Ideas — demo\n\n- I-1 — /);
  });
  it('refuses empty words', () => {
    expect(() => addSiteChange({ ...base, ideasText: '', words: ' ' })).toThrow('Type what should change first');
  });
});

describe('SITES.md ids (BL-88)', () => {
  it('"[id: slate-live]" is cut from the line and kept beside it; a line without one has none', () => {
    const s = parseSites(CK_SITES) as Sites;
    expect(s.privateOnly.slice(0, 2)).toEqual(["The Slate's odds", 'The travel map']);
    expect(s.ids).toMatchObject({ "The Slate's odds": 'slate-odds', 'The name: CalendarKit on the private site, Hoops Calendar on the public one': 'site-name' });
    expect(s.ids!['The travel map']).toBeUndefined();
    expect(CK_SITES.match(/\[id:/g)).toHaveLength(Object.keys(s.ids!).length);
  });
  it('the part of the site is the first word of the id, never guessed from the sentence', () => {
    expect([groupOf('slate-live'), groupOf('cup'), groupOf(undefined)]).toEqual(['Slate', 'Cup', 'Other']);
  });
});

describe('the words of each site (BL-88)', () => {
  it('reads the ways calendarkit writes them', () => {
    expect(splitDifferent('Back-to-backs: "B2B" with a dot on the Slate and "1/2" on the calendars on the private site, "B2B 1/2" everywhere on the public one')).toEqual({ feature: 'Back-to-backs', private: '"B2B" with a dot on the Slate and "1/2" on the calendars', public: '"B2B 1/2" everywhere' });
    expect(splitDifferent('Pictures: always with the name on the public site, only when you switch it on on the private one')).toEqual({ feature: 'Pictures', private: 'only when you switch it on', public: 'always with the name' });
    expect(splitDifferent("A team's calendar by month: on the public site the two teams stand one above the other in each day, on the private one side by side")).toEqual({ feature: "A team's calendar by month", private: 'side by side', public: 'the two teams stand one above the other in each day' });
    expect(splitDifferent('A bookmark saved before 27 December: the public site shows today, the private one the day it had')).toEqual({ feature: 'A bookmark saved before 27 December', private: 'the day it had', public: 'shows today' });
  });
  it('anything else is not split', () => {
    for (const l of ['The team calendar: small squares on the public one', 'It opens A on the private site, and B on the public one', 'X: a on the private site, b on the private one']) expect(splitDifferent(l)).toBeNull();
  });
});

describe('rows, groups, counts, what can be asked (BL-88)', () => {
  const ck = async (ideas?: string) => (await bothData(ideas)).projects.find((p) => p.repo === 'calendarkit')!;
  it('a row per line, then the planned ones', async () => {
    const rows = siteRows(await ck());
    expect(rows.map((r) => [r.feature, r.private, r.public, r.group])).toEqual([
      ["The Slate's odds", true, false, 'Slate'],
      ['The travel map', true, false, 'Other'],
      ['The Cup\'s "History" tab', true, false, 'Cup'],
      ['Live scores while games are on, and the final score as soon as a game ends (the public site gets its scores once a day)', true, false, 'Slate'],
      ['"Add to my calendar" in a game\'s menu: Google Calendar, or a file for any other calendar', false, true, 'Schedule'],
      ['The name', 'CalendarKit', 'Hoops Calendar', 'Site'],
      ['The team calendar: small squares on the public one', 'not the same', 'not the same', 'Other'],
      ['You get a new button.', 'planned', false, 'Other'],
      ['Strangers get a welcome.', false, 'planned', 'Other'],
    ]);
    expect(rowGroups(rows).map((g) => [g.name, g.rows.length])).toEqual([['Slate', 2], ['Cup', 1], ['Schedule', 1], ['Site', 1], ['Other', 4]]);
    expect((['all', 'private', 'public', 'different'] as const).map((f) => filterRows(rows, f).length)).toEqual([9, 5, 2, 2]);
  });
  it('only the sentences that make sense for the row', async () => {
    const rows = siteRows(await ck());
    const asks = (kind: string, planned: boolean) => asksFor(rows.find((r) => r.kind === kind && !!r.planned === planned)!);
    expect(asks('private', false)).toEqual([ASK.putPublic]);
    expect(asks('public', false)).toEqual([ASK.offPublic, ASK.privateOnly]);
    expect(asks('different', false)).toEqual([ASK.privateOnly]);
    expect(asks('private', true)).toEqual([ASK.putPublic]);
    expect(asks('public', true)).toEqual([ASK.privateOnly]);
  });
  it('"asked 28 Dec" while the idea is there, also with a reason tag; for that row only', async () => {
    const before = siteRows(await ck());
    for (const r of before) {
      const { ideas } = addSiteChange({ ideasText: CK_IDEAS, backlog: null, built: null, repo: 'calendarkit', list: r.list, line: r.line, words: ASK.putPublic, date: '2026-12-28' });
      const p = await ck(ideas.replace('(2026-12-28)', '(2026-12-28) [why: later]'));
      expect(siteRows(p).filter((x) => askedOf(x, p.ideas)).map((x) => x.line)).toEqual([r.line]);
      expect(askedOf(r, p.ideas)).toEqual({ text: 'asked 28 Dec', words: ASK.putPublic });
      expect(askedOf(r, (await ck()).ideas)).toBeNull();
    }
  });
});

describe('the filter in the address (BL-88)', () => {
  it('goes there and back; an unknown one is all', () => {
    const n = parseHash('#/sites?show=calendarkit:private,rotationkit:public');
    expect(n.show).toEqual({ calendarkit: 'private', rotationkit: 'public' });
    expect(parseHash(hrefOf(n))).toEqual(n);
    expect(parseHash('#/sites?show=calendarkit:odd').show).toBeUndefined();
    expect(hrefOf({ ...n, show: { calendarkit: 'all' } })).toBe('#/sites');
  });
  it('the tab opens the page as it was left', () => {
    saveShow({ calendarkit: 'different' });
    expect(hrefOf(whereTarget(parseHash('#/'), 'sites'))).toBe('#/sites?show=calendarkit:different');
  });
});

describe('the page', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ versions: { calendarkit: { private: '1.218.2', public: '1.218.2' }, rotationkit: { private: null, public: null } } }))));
  });
  const show = async (hash = '#/sites') => render(<View data={await bothData()} nav={parseHash(hash)} go={() => {}} now={new Date('2026-12-26T10:00:00Z')} />);

  it('one section per living project with two sites; one request for all versions', async () => {
    await show();
    expect(screen.getAllByRole('article').map((a) => a.dataset.testid).sort()).toEqual(['both-broken', 'both-calendarkit', 'both-listless', 'both-rotationkit']);
    const ck = within(document.getElementById('both-sites-calendarkit')!);
    expect((await ck.findByTestId('both-gap')).textContent).toBe('same version');
    expect(ck.getByTestId('both-private').textContent).toBe('Private v1.218.2 ↗');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith('/api/versions');
  });

  it('not live yet, a list nobody wrote, an empty list, a version that could not be read, no file, a broken file', async () => {
    await show();
    const rot = within(document.getElementById('both-sites-rotationkit')!);
    expect((await rot.findByTestId('both-gap')).textContent).toBe("could not read the private site's version");
    expect(rot.getByTestId('both-public').textContent).toBe('Public: not live yet');
    expect(rot.getAllByTestId('both-row')).toHaveLength(2);
    expect(rot.getByTestId('both-filter-public').textContent).toBe('Only public 0');
    expect(rot.getByTestId('both-unwritten').textContent).toBe('What both sites have, but not the same, is not written down yet.');
    expect(document.getElementById('both-sites-listless')!.textContent).toContain('the list of what is different between them is not written yet');
    expect(document.getElementById('both-sites-broken')!.textContent).toContain('could not be read: line 2');
  });

  it('the plan’s private only and public only items are grey rows, not the ones for both', async () => {
    await show();
    const grey = [...document.querySelectorAll('.both-planned')];
    expect(grey.map((e) => e.textContent)).toEqual(['CK-190 You get a new button.planned—', 'CK-192 Strangers get a welcome. · waiting for your OK—planned']);
  });

  it('the address’s filter: only those rows, and a filter with none says so', async () => {
    await show('#/sites?show=calendarkit:different,rotationkit:public');
    const ck = within(document.getElementById('both-sites-calendarkit')!);
    expect(ck.getAllByTestId('both-row')).toHaveLength(2);
    expect(ck.getByTestId('both-filter-different').getAttribute('aria-pressed')).toBe('true');
    expect(ck.getByTestId('both-filter-all').textContent).toBe('All 9');
    expect(document.getElementById('both-sites-rotationkit')!.textContent).toContain('Nothing here.');
  });

  it('the card keeps its fold and links here; a two-site project without the file no longer says "One site"', async () => {
    await show('#/projects');
    const card = within(screen.getByTestId('card-calendarkit'));
    expect(card.getByTestId('private-only')).toBeTruthy();
    expect(card.getByTestId('sites-page-link').getAttribute('href')).toBe('#/sites');
    expect(within(screen.getByTestId('card-listless')).getByTestId('sites-line').textContent).toBe('Two sites: listless.example.com · what is different between them is not written yet');
    expect(within(screen.getByTestId('card-single')).getByTestId('site-count').textContent).toBe('One site:');
    expect(fetch).not.toHaveBeenCalled();
  });
});
