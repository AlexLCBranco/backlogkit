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
    // BL-53: his own steps first, then the build steps, file order kept in both.
    expect(open.map((li) => li.querySelector('[data-testid="gp-who"]')!.textContent)).toEqual(['You', 'You', 'You', 'You', 'You', 'Claude Code', 'Claude Code']);
    expect(demo.getByTestId('gp-mine').querySelector('h3')!.textContent).toBe('Waiting on you (5)');
    expect(demo.getByTestId('gp-build').querySelector('h3')!.textContent).toBe('Build steps (2)');
    const done = demo.getByTestId('gp-done');
    expect(done.tagName).toBe('DETAILS');
    expect(done.hasAttribute('open')).toBe(false);
    expect(done.querySelector('summary')!.textContent).toBe('Done (2)');
    expect(demo.getByTestId('gp-notes').querySelector('summary')!.textContent).toBe('Notes');

    const shiny = within(screen.getByTestId('gp-shiny'));
    expect(shiny.getByTestId('gp-left').textContent).toBe('Ready to post');
    expect(shiny.queryByTestId('gp-mine')).toBeNull();
    expect(shiny.queryByTestId('gp-build')).toBeNull();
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

const TAGGED = [
  'Public name: T', 'Status: S', '', '## Steps', '',
  '- [ ] Claude Code: build it',
  '- [ ] Owner: decide the money [notes: Money and the reason to launch]',
  '- [x] Owner: pick a name',
  '- [ ] Owner: read [notes: this] first, then say go',
  '- [ ] Claude chat: write it up',
  '- [ ] Owner: check hosting [notes: Not a heading]',
  '', '## What the terms say', '', '- Rule one.', '', '## Money and the reason to launch', '', 'It earns nothing.', '- Costs nothing.', '', '## Later', '', 'Not now.', '',
].join('\r\n');

describe('"[notes: <heading>]" tags (BL-53)', () => {
  const g = parseGoPublic(TAGGED)!;

  it('the tag is cut from the text; the step keeps the heading and that one section only', () => {
    expect(g.steps[1]).toEqual({
      done: false, who: 'You', text: 'decide the money', notes: 'Money and the reason to launch',
      section: '## Money and the reason to launch\n\nIt earns nothing.\n- Costs nothing.',
    });
  });

  it('a heading that is not in the file: tag cut, heading kept, section null', () => {
    expect(g.steps[5]).toEqual({ done: false, who: 'You', text: 'check hosting', notes: 'Not a heading', section: null });
  });

  it('a step without a tag is unchanged, and a "[notes: ...]" in the middle of a step is plain text', () => {
    expect(g.steps[0]).toEqual({ done: false, who: 'Claude Code', text: 'build it' });
    expect(g.steps[3]).toEqual({ done: false, who: 'You', text: 'read [notes: this] first, then say go' });
  });

  it('the last section runs to the end of the file; the full notes are unchanged', () => {
    expect(parseGoPublic('## Steps\n- [ ] Owner: x [notes: Later]\n## A\na\n## Later\nNot now.\n')!.steps[0]!.section).toBe('## Later\nNot now.');
    expect(g.notes.startsWith('## What the terms say')).toBe(true);
    expect(g.notes).toContain('## Later');
  });
});

describe('his steps first (BL-53)', () => {
  it('order: his open steps, then the build steps, file order kept; counts across sites', async () => {
    const { myOpenSteps, buildOpenSteps, waitingOnYou } = await import('../src/goPublic');
    const g = parseGoPublic(TAGGED)!;
    expect(myOpenSteps(g).map((s) => s.text)).toEqual(['decide the money', 'read [notes: this] first, then say go', 'check hosting']);
    expect(buildOpenSteps(g).map((s) => s.text)).toEqual(['build it', 'write it up']);
    const none = parseGoPublic(ALL_DONE)!;
    const build = parseGoPublic('## Steps\n- [ ] Claude Code: x\n')!;
    expect(waitingOnYou([{ goPublic: g }, { goPublic: none }, { goPublic: build }, { goPublic: parseGoPublic(OWNER_ONLY)! }])).toBe('Waiting on you: 4 steps across 2 sites');
    expect(waitingOnYou([{ goPublic: parseGoPublic(OWNER_ONLY)! }])).toBe('Waiting on you: 1 step across 1 site');
    expect(waitingOnYou([{ goPublic: none }, { goPublic: build }])).toBeNull();
  });

  it('the page: block first with its count, no block without his steps, the fold shows that section only, missing heading said', async () => {
    show(await load({ demo: TAGGED, shiny: '## Steps\n- [ ] Claude Code: x\n', quiet: OWNER_ONLY }), '#/public');
    expect(screen.getByTestId('gp-waiting').textContent).toBe('Waiting on you: 4 steps across 2 sites');
    const demo = screen.getByTestId('gp-demo');
    expect([...demo.querySelectorAll('h3')].map((h) => h.textContent)).toEqual(['Waiting on you (3)', 'Build steps (2)']);
    const why = within(demo).getAllByTestId('gp-why');
    expect(why).toHaveLength(1);
    expect(why[0]!.hasAttribute('open')).toBe(false);
    expect(why[0]!.querySelector('summary')!.textContent).toBe('Why / details');
    expect([...why[0]!.querySelectorAll('h4')].map((h) => h.textContent)).toEqual(['Money and the reason to launch']);
    expect(why[0]!.textContent).toContain('It earns nothing.');
    expect(why[0]!.textContent).not.toContain('Not now.');
    expect(within(demo).getByTestId('gp-section-missing').textContent).toBe(' (notes section not found: Not a heading)');
    expect(within(demo).getByTestId('gp-notes')).toBeTruthy(); // the full Notes fold stays
    expect(within(screen.getByTestId('gp-shiny')).queryByTestId('gp-mine')).toBeNull();
  });

  it('no open step of his anywhere: no top line', async () => {
    show(await load({ demo: ALL_DONE }), '#/public');
    expect(screen.queryByTestId('gp-waiting')).toBeNull();
  });
});
