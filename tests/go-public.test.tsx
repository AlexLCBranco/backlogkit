// @vitest-environment jsdom
// BL-47: GO_PUBLIC.md is read from each repo and shown on the Going public page (#/public), read only.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { parseGoPublic } from '../lib/go-public.mjs';
import { loadAll } from '../lib/github.mjs';
import { View } from '../src/App';
import { parseHash, titleOf } from '../src/nav';
import type { Data } from '../src/types';
import { BACKLOG, BUILT, IDEAS, mockGithub, projectsJson } from './fixtures';

const STATMUSE = readFileSync('tests/go-public-statmuse.md', 'utf8'); // the real file, 2026-12-13
const ALL_DONE = 'Public name: Shiny\nStatus: live soon\n\n## Steps\n\n- [x] Owner: pick a name\n- [X] Claude Code: build it\n';
const NO_STEPS = 'Public name: Quiet\nStatus: thinking about it\n\nNothing planned yet.\n';
const OWNER_ONLY = 'Public name: Asker\nStatus: waiting on you\n\n## Steps\n\n- [ ] Owner: say go\n';

describe('parseGoPublic (BL-47)', () => {
  it('reads the real statmuse-builder file: public name, status, steps in order with who, and the notes', () => {
    const g = parseGoPublic(STATMUSE)!;
    expect(g.publicName).toBe('Hoop Question Builder');
    expect(g.status).toBe('parked. Owner, 2026-12-13: not now; this will not be his first public site.');
    expect(g.hasSteps).toBe(true);
    expect(g.steps).toHaveLength(9);
    expect(g.steps.filter((s) => s.done)).toHaveLength(2);
    expect(g.steps[0]).toEqual({ done: true, who: 'Claude chat', text: "check StatMuse's rules for linking and for third-party tools (2026-12-13; findings below)" });
    expect(g.steps[2]).toEqual({ done: false, who: 'You', text: 'say "go" for going public (this unblocks SM-22)' });
    expect(g.steps.map((s) => s.who)).toEqual(['Claude chat', 'You', 'You', 'You', 'You', 'You', 'Claude Code', 'Claude Code', 'You']);
    expect(g.notes.startsWith('## What the StatMuse terms say')).toBe(true);
    expect(g.notes).toContain('## Names that were dropped');
    expect(g.notes).not.toContain('- [ ]');
  });

  it('a file with no steps section: name and status, no steps, hasSteps false', () => {
    expect(parseGoPublic(NO_STEPS)).toEqual({ publicName: 'Quiet', status: 'thinking about it', hasSteps: false, steps: [], notes: '' });
  });

  it('notes after the steps are kept as written and never read as steps', () => {
    const g = parseGoPublic('Public name: N\r\nStatus: S\r\n## Steps\r\n- [ ] Claude chat: one\r\n## Notes\r\n- [ ] Owner: not a step\r\nText.\r\n')!;
    expect(g.steps).toEqual([{ done: false, who: 'Claude chat', text: 'one' }]);
    expect(g.notes).toBe('## Notes\n- [ ] Owner: not a step\nText.');
  });

  it('no file → null; missing name or status → null (shown as a dash), never guessed', () => {
    expect(parseGoPublic(null)).toBeNull();
    const g = parseGoPublic('## Steps\n- [ ] Somebody: do it\n')!;
    expect([g.publicName, g.status]).toEqual([null, null]);
    expect(g.steps[0]).toEqual({ done: false, who: null, text: 'Somebody: do it' });
  });
});

async function load(goPublic: Record<string, string>): Promise<Data> {
  const repos = ['demo', 'shiny', 'quiet', 'tomb'];
  const { fetchImpl } = mockGithub({
    repos: repos.map((name) => ({ name })),
    files: {
      demo: { 'FEATURE_BACKLOG.md': BACKLOG, 'BUILT.md': BUILT, 'IDEAS.md': IDEAS, ...(goPublic.demo ? { 'GO_PUBLIC.md': goPublic.demo } : {}) },
      ...Object.fromEntries(repos.slice(1).map((r) => [r, { 'FEATURE_BACKLOG.md': '## Ready\n', ...(goPublic[r] ? { 'GO_PUBLIC.md': goPublic[r] } : {}) }])),
    },
    projectsJson: projectsJson(repos.map((repo) => ({ repo, description: null, url: null, status: repo === 'tomb' ? 'dead' : 'active', devices: null }))),
  });
  return (await loadAll({ token: 'tok', fetchImpl })) as Data;
}

const show = (data: Data, hash: string) => render(<View data={data} nav={parseHash(hash)} go={() => {}} now={new Date('2026-12-13T10:00:00Z')} />);
afterEach(cleanup);

describe('the Going public page (BL-47)', () => {
  it('one box per project with the file: counts, open steps first with who, done folded, notes folded; dead and file-less projects are not there', async () => {
    show(await load({ demo: STATMUSE, shiny: ALL_DONE, quiet: NO_STEPS, tomb: OWNER_ONLY }), '#/public');
    expect(titleOf(parseHash('#/public'))).toBe('BacklogKit · Going public');
    const boxes = [...screen.getByTestId('go-public').querySelectorAll('article')].map((a) => a.getAttribute('data-testid'));
    expect(boxes.sort()).toEqual(['gp-demo', 'gp-quiet', 'gp-shiny']); // no tomb (dead)

    const demo = within(screen.getByTestId('gp-demo'));
    expect(demo.getByTestId('gp-public-name').textContent).toBe('Hoop Question Builder');
    expect(demo.getByTestId('gp-status').textContent).toMatch(/^Status: parked\./);
    expect(demo.getByTestId('gp-left').textContent).toBe('7 steps left');
    const open = demo.getAllByTestId('gp-step');
    expect(open).toHaveLength(7);
    expect(open[0]!.textContent).toBe('You say "go" for going public (this unblocks SM-22)');
    expect(open.map((li) => li.querySelector('[data-testid="gp-who"]')!.textContent)).toEqual(['You', 'You', 'You', 'You', 'Claude Code', 'Claude Code', 'You']);
    const done = demo.getByTestId('gp-done');
    expect(done.tagName).toBe('DETAILS');
    expect(done.hasAttribute('open')).toBe(false);
    expect(done.querySelector('summary')!.textContent).toBe('Done (2)');
    expect(demo.getByTestId('gp-notes').querySelector('summary')!.textContent).toBe('Notes');

    const shiny = within(screen.getByTestId('gp-shiny'));
    expect(shiny.getByTestId('gp-left').textContent).toBe('Ready to post');
    expect(shiny.queryByTestId('gp-open')).toBeNull();
    expect(shiny.getByTestId('gp-done').querySelector('summary')!.textContent).toBe('Done (2)');

    const quiet = within(screen.getByTestId('gp-quiet'));
    expect(quiet.getByTestId('gp-no-steps').textContent).toBe('This file has no steps list.');
  });

  it('no project has the file: the page says so', async () => {
    show(await load({ tomb: OWNER_ONLY }), '#/public');
    expect(screen.getByTestId('gp-empty').textContent).toBe('No site is getting ready to go public yet.');
  });

  it('an open "Owner" step does not change "Your turn"', async () => {
    show(await load({}), '#/');
    const before = screen.getByTestId('your-turn').textContent;
    cleanup();
    show(await load({ demo: OWNER_ONLY, shiny: STATMUSE }), '#/');
    expect(screen.getByTestId('your-turn').textContent).toBe(before);
    expect(screen.getByTestId('your-turn').textContent).not.toContain('say go');
  });

  it('#/public is an address of its own, without project chips', () => {
    expect(parseHash('#/public?p=demo')).toMatchObject({ page: 'public', p: [] });
  });
});
