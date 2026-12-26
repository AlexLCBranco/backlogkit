// @vitest-environment jsdom
// BL-82: the "Public vs private" page: SITES.md's third list, the versions behind, the version reader, and the page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { parseBuiltDays } from '../lib/lists.mjs';
import { addSiteChange } from '../lib/moves.mjs';
import { parseSites } from '../lib/sites.mjs';
import { VERSION_TTL_MS, loadVersions, readVersion, versionReader, versionUrl } from '../lib/versions.mjs';
import { View } from '../src/App';
import { compareVersions, siteGap, versionsBetween } from '../src/bothSites';
import { parseHash } from '../src/nav';
import { mockGithub } from './fixtures';
import { CK_BUILT, PRIVATE_URL, PUBLIC_URL, THREE_LISTS, TWO_LISTS, bothData } from './both-sites-fixtures';

const built = parseBuiltDays(CK_BUILT);
const both = { private: PRIVATE_URL, public: PUBLIC_URL };
const text = (v: Parameters<typeof siteGap>[1], sites: Parameters<typeof siteGap>[0] = both) => siteGap(sites, v, built).map((g) => `${g.kind}: ${g.text}`);

afterEach(() => {
  cleanup();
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
    expect(rot.getByTestId('both-public-only').textContent).toContain('Nothing.');
    expect(rot.getByTestId('both-different').textContent).toContain('This list is not written yet.');
    expect(document.getElementById('both-sites-listless')!.textContent).toContain('the list of what is different between them is not written yet');
    expect(document.getElementById('both-sites-broken')!.textContent).toContain('could not be read: line 2');
  });

  it('"coming": the plan’s private only and public only items, not the ones for both', async () => {
    await show();
    expect(screen.getAllByTestId('both-coming-item').map((e) => e.textContent)).toEqual(['CK-190 You get a new button.Private only', 'CK-192 Strangers get a welcome.Public only · waiting for your OK']);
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
