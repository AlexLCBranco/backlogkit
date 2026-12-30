// BL-87: the chain lines of REPORTS.md, and the strip made from them (and from the build runner's report).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseChain } from '../lib/chain.mjs';
import type { RunnerStatus, StatusLine } from '../lib/runner-status.mjs';
import { chainStrip, chainStrips, CHAIN_NOTE, runnerStrips, stripsOf } from '../src/chain';
import type { Data } from '../src/types';
import { BATCH_FILES, batchData } from './batch-fixtures';

const at = (hhmm: string, day = '2026-12-30') => new Date(`${day}T${hhmm}:00`);
const D = '## 2026-12-30 — ';
const START = `${D}Chain started: Batch A, Batch Q, Batch R, BD-9`;
const file = (...newestFirst: string[]) => `# Reports\n\nNewest first.\n\n${newestFirst.join('\n\n')}\n`;
const A = `${D}Batch A: AL-1, AL-2\n\nBuilt both.`;
const Q = `${D}Batch Q: AL-4\n\nBuilt it.`;
const states = (text: string) => parseChain(text)!.batches.map((b) => `${b.name} ${b.state}`);

describe('parseChain (BL-87)', () => {
  it('just started: the first batch is next, the others wait', () => {
    expect(states(file(START, `${D}Batch A: AL-0\n\nAn older Batch A.`))).toEqual(['A next', 'Q waiting', 'R waiting', 'BD-9 waiting']);
  });
  it('two built: each has its own report', () => {
    const c = parseChain(file(Q, A, START))!;
    expect(c.batches.map((b) => b.state)).toEqual(['built', 'built', 'next', 'waiting']);
    expect(c.batches[0]!.report).toEqual({ date: '2026-12-30', heading: 'Batch A: AL-1, AL-2', text: 'Built both.' });
    expect(c.endedOn).toBeNull();
  });
  it('stopped: the batch and why; what came after it was not reached, also when the stopped batch wrote a report', () => {
    const r = `${D}Batch R: AL-7\n\nThe tests failed.`;
    const c = parseChain(file(`${D}Chain ended: built A, Q · stopped at R: 2 tests failed: the menu, the list.`, r, Q, A, START))!;
    expect(c.batches.map((b) => [b.state, b.why])).toEqual([['built', null], ['built', null], ['stopped', '2 tests failed: the menu, the list.'], ['not reached', null]]);
    expect(c.batches[2]!.report!.text).toBe('The tests failed.');
    expect(states(file(`${D}Chain ended: built none · stopped at Batch A: it asks something.`, START))).toEqual(['A stopped', 'Q not reached', 'R not reached', 'BD-9 not reached']);
    expect(states(file(`${D}Chain ended: built A, Q, R · stopped at BD-9: too big`, START)).at(-1)).toBe('BD-9 stopped');
  });
  it('a stopped batch that another chat built later is built', () => {
    expect(states(file(`${D}Batch R: AL-7\n\nDone.`, `${D}Chain ended: built A, Q · stopped at R: no.`, Q, A, START))).toEqual(['A built', 'Q built', 'R built', 'BD-9 not reached']);
  });
  it('built all', () => expect(states(file(`${D}Chain ended: built all 4`, START))).toEqual(['A built', 'Q built', 'R built', 'BD-9 built']));
  it('an item with no batch is matched by its ID; the newest chain counts; CRLF reads the same; none → null', () => {
    expect(states(file(`${D}BD-9\n\nBuilt.`, START)).at(-1)).toBe('BD-9 built');
    expect(states(file(`${D}Chain started: Batch C, Batch D`, `${D}Chain ended: built all 4`, START))).toEqual(['C next', 'D waiting']);
    expect(parseChain(file(Q, A, START).replace(/\n/g, '\r\n'))).toEqual(parseChain(file(Q, A, START)));
    expect(parseChain(file(A))).toBeNull();
    expect(parseChain(null)).toBeNull();
    expect(parseChain(file(`${D}Chain started: ???`))).toBeNull();
  });
  it('reads the lines a real chain wrote (the trial of BL-86, 2026-12-30)', () => {
    expect(states(readFileSync('tests/chain-reports-2026-12-30.md', 'utf8'))).toEqual(['A built', 'B built']);
  });
});

/** alpha's lists (batches A, B with a stuck item, AL-5) with this REPORTS.md; every line of it saved at `time(line text)`. */
async function data(reports: string, time: (line: string) => Date | null): Promise<Data> {
  const lineTimes = { alpha: reports.split('\n').map((l) => time(l)?.toISOString() ?? null) };
  return batchData({ ...BATCH_FILES, alpha: { ...BATCH_FILES.alpha, 'REPORTS.md': reports } }, { lineTimes, now: () => at('15:00') });
}
const times = (l: string) => (/started/.test(l) ? at('12:00') : /Batch A:/.test(l) ? at('12:40') : /Batch Q:/.test(l) ? at('13:10') : /ended/.test(l) ? at('14:10') : at('08:00'));
const alpha = (d: Data) => d.projects.find((p) => p.repo === 'alpha')!;
const words = (d: Data, now: Date) => chainStrip(d, alpha(d), now)?.pieces.map((p) => `${p.name} ${p.words}`);

describe('the strip of a chat’s chain (BL-87)', () => {
  it('says when each batch was built, what is next, and that the site can’t see the chat', async () => {
    const d = await data(file(Q, A, START), times);
    expect(d.problems).toEqual([]);
    expect(words(d, at('15:00'))).toEqual(['A built 12:40', 'Q built 13:10', 'R is next', 'BD-9 waiting']);
    const s = chainStrip(d, alpha(d), at('15:00'))!;
    expect(s).toMatchObject({ phase: 'running', goOn: null, said: `Last word 13:10. ${CHAIN_NOTE}` });
    expect(CHAIN_NOTE).toBe('This is the last thing the chat reported. The site cannot see whether it is still working.');
  });
  it('no new line for 3 hours: "No word since 13:10", with the message to go on', async () => {
    const d = await data(file(Q, A, START), times);
    expect(chainStrip(d, alpha(d), at('16:09'))!.phase).toBe('running');
    const s = chainStrip(d, alpha(d), at('16:10'))!;
    expect(s.phase).toBe('quiet');
    expect(s.said).toMatch(/^No word since 13:10\. /);
    expect(s.goOn!.copy).toMatch(/^Build these batches one after another: Batch A: AL-1, AL-2\. Batch B: AL-4\./);
  });
  it('stopped: why, and the message to go on; when all that is left is stuck it says so', async () => {
    const reports = file(`${D}Chain ended: built A, Q · stopped at R: 2 tests failed.`, Q, A, START);
    const d = await data(reports, times);
    const s = chainStrip(d, alpha(d), at('20:00'))!;
    expect(s.pieces.map((p) => `${p.name} ${p.words}`)).toEqual(['A built 12:40', 'Q built 13:10', 'R stopped: 2 tests failed.', 'BD-9 not started']);
    expect(s).toMatchObject({ phase: 'ended', said: 'The chat said the chain ended 14:10.', nothingLeft: false });
    expect(s.goOn!.copy).toContain('Batch B: AL-4');
    const stuck = { ...d, projects: d.projects.map((p) => (p.repo === 'alpha' ? { ...p, planned: d.projects.find((x) => x.repo === 'gamma')!.planned } : p)) };
    expect(chainStrip(stuck, alpha(stuck), at('20:00'))).toMatchObject({ goOn: null, nothingLeft: true });
  });
  it('one batch left: the button copies that batch’s own message', async () => {
    const one = { 'FEATURE_BACKLOG.md': '## Ready\n\n### ON-1 — One\n**Batch:** R\nText.\n', 'REPORTS.md': file(`${D}Chain ended: built A, Q · stopped at R: no.`, START) };
    const d = await batchData({ one }, { lineTimes: { one: [] }, now: () => at('15:00') });
    expect(chainStrips(d, at('15:00'))[0]!.goOn!.copy).toMatch(/^Build the backlog\. BacklogKit says the top batch is Batch R: ON-1\./);
  });
  it('built all: shown that day only; one that left something: 7 days', async () => {
    const done = await data(file(`${D}Chain ended: built all 4`, START), times);
    expect(words(done, at('23:00'))).toEqual(['A built', 'Q built', 'R built', 'BD-9 built']);
    expect(words(done, at('00:10', '2026-12-31'))).toBeUndefined();
    const open = await data(file(A, START), times);
    expect(words(open, at('12:00', '2027-01-05'))).toBeDefined();
    expect(words(open, at('12:00', '2027-01-06'))).toBeUndefined();
  });
  it('no times from GitHub: they are left out and the page says so; the day decides about "no word"', async () => {
    const d = await batchData({ ...BATCH_FILES, alpha: { ...BATCH_FILES.alpha, 'REPORTS.md': file(A, START) } }, { now: () => at('15:00') });
    expect(d.problems.join()).toContain('When the batches of a chain were built is not read');
    expect(words(d, at('23:00'))![0]).toBe('A built');
    expect(chainStrip(d, alpha(d), at('23:00'))!.phase).toBe('running');
    expect(chainStrip(d, alpha(d), at('09:00', '2026-12-31'))).toMatchObject({ phase: 'quiet' });
  });
  it('the chain’s own lines are no report: "Last sessions" keeps showing the real ones', async () => {
    const d = await data(file(`${D}Chain ended: built all 4`, Q, A, START), times);
    expect(alpha(d).reports.map((r) => r.heading)).toEqual(['Batch Q: AL-4', 'Batch A: AL-1, AL-2']);
  });
});

describe('the strip of the build runner’s run (BL-87)', () => {
  const line = (letter: string | null, ids: string[], state: StatusLine['state'], detail: string | null = null): StatusLine => ({ entry: { repo: 'alpha', letter, ids }, state, detail });
  const run = (over: Partial<RunnerStatus>, ...lines: StatusLine[]): RunnerStatus => ({ state: 'running', startedAt: at('12:00').toISOString(), updatedAt: at('14:00').toISOString(), endedAt: null, timeoutMinutes: 180, lines, ...over });
  it('comes from its own status: built, building, waiting; no button while it runs', async () => {
    const d = await batchData();
    d.runnerStatus = run({}, line('A', ['AL-1', 'AL-2'], 'built', '1.4.0'), line('B', ['AL-4'], 'building', at('13:30').toISOString()), line(null, ['AL-5'], 'waiting'));
    const [s] = stripsOf(d, 'alpha', at('14:05'));
    expect(s!.who).toBe('runner');
    expect(s!.pieces.map((p) => `${p.name} ${p.words}`)).toEqual(['A built (v1.4.0)', 'B building now (since 13:30)', 'AL-5 waiting']);
    expect(s).toMatchObject({ phase: 'running', goOn: null, nothingLeft: false });
    expect(s!.said).toMatch(/^Last word 14:00\. This is the last thing the runner reported\./);
  });
  it('ended with a stopped batch: red with why and the button; a stop the runner tries again is grey', async () => {
    const d = await batchData();
    d.runnerStatus = run({ state: 'ended', endedAt: at('14:00').toISOString() }, line('B', ['AL-4'], 'stopped', 'The **tests** failed.'), line(null, ['AL-5'], 'not reached'));
    const s = runnerStrips(d, at('15:00'))[0]!;
    expect(s.pieces.map((p) => [p.kind, p.words])).toEqual([['stopped', 'stopped: The tests failed.'], ['left', 'not started']]);
    expect(s.goOn).not.toBeNull();
    d.runList = { file: true, entries: [{ repo: 'alpha', letter: null, ids: ['AL-5'] }], bad: [] };
    d.runnerStatus = run({ state: 'ended', endedAt: at('14:00').toISOString() }, line(null, ['AL-5'], 'stopped', 'x'));
    const again = runnerStrips(d, at('15:00'))[0]!;
    expect(again.pieces[0]).toMatchObject({ kind: 'left', words: 'stopped in the last run (today 14:00) · the runner will try it again' });
    expect(again.goOn).toBeNull();
  });
  it('work left on the PC: the button copies the sentence that finishes it, not a new build', async () => {
    const d = await batchData();
    d.runnerStatus = run({ state: 'ended', endedAt: at('14:00').toISOString() }, { ...line('B', ['AL-4'], 'stopped', 'Stopped: too long.'), left: { commits: 2, ids: ['AL-4'] } });
    const s = runnerStrips(d, at('15:00'))[0]!;
    expect(s.pieces[0]!.words).toBe('stopped: too long.');
    expect(s.goOn).toMatchObject({ label: 'Copy: finish this first', copy: expect.stringMatching(/^AL-4 is committed locally but not pushed/) });
  });
  it('no run, or an old one: no strip', async () => {
    const d = await batchData();
    expect(runnerStrips(d)).toEqual([]);
    d.runnerStatus = run({ state: 'ended', endedAt: at('14:00').toISOString() }, line('A', ['AL-1'], 'built'));
    expect(runnerStrips(d, at('15:00'))).toHaveLength(1);
    expect(runnerStrips(d, at('15:00', '2026-12-31'))).toEqual([]);
  });
});
