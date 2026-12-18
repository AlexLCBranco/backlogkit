// BL-63: the Runner page's maths (src/runProgress.ts) and RUNNER_STATUS.md's minutes (lib/runner-status.mjs).
import { describe, expect, it } from 'vitest';
import { cutOffStatus, parseRunnerStatus, runnerStatusText, type RunnerStatus, type StatusLine } from '../lib/runner-status.mjs';
import { runProgress } from '../src/runProgress';
import { batchGuess } from '../src/runStatus';
import type { Data } from '../src/types';

const at = (hhmm: string) => new Date(`2026-12-17T${hhmm}:00`).toISOString(); // local time
const line = (repo: string, letter: string | null, ids: string[], state: StatusLine['state'], detail: string | null, guess?: number | null, took?: number | null): StatusLine => ({
  entry: { repo, letter, ids },
  state,
  detail,
  ...(guess !== undefined ? { guess, took: took ?? null } : {}),
});
const run = (lines: StatusLine[], over: Partial<RunnerStatus> = {}): RunnerStatus => ({ state: 'running', startedAt: at('01:00'), updatedAt: at('02:00'), endedAt: null, timeoutMinutes: 180, lines, ...over });

// 5 batches, guesses 45 + 30 + 60 + 40 + 25 = 200 min
const five = (building: StatusLine['state'] = 'building', since = at('02:00')) =>
  run([
    line('calendarkit', 'S', ['CK-101'], 'built', '1.156.0', 45, 37),
    line('calendarkit', 'U', ['CK-103'], 'built', '1.157.0', 30, 33),
    line('gauntlet', 'Q', ['GT-63', 'GT-64'], building, building === 'building' ? since : null, 60),
    line('footykit', 'J', ['FK-76'], 'waiting', null, 40),
    line('boardkit', null, ['BD-9'], 'waiting', null, 25),
  ]);

describe('RUNNER_STATUS.md minutes', () => {
  it('guess and took are written and read back; "none" is no guess; an old line has neither', () => {
    const s = five();
    s.lines[4]!.guess = null;
    const text = runnerStatusText(s);
    expect(text).toContain('- calendarkit Batch S: CK-101 (guess 45 min, took 37 min) → built: 1.156.0\n');
    expect(text).toContain('- boardkit BD-9 (guess none) → waiting\n');
    expect(parseRunnerStatus(text)).toEqual(s);
    const old = parseRunnerStatus('Run: running\nStarted: 2026-12-17T01:00:00Z\nUpdated: 2026-12-17T02:00:00Z\n- a Batch A: A-1 → built: 1.0.0\n- a Batch B: A-2 → waiting\n')!;
    expect(old.lines.map((l) => [l.state, l.detail, 'guess' in l, 'took' in l])).toEqual([['built', '1.0.0', false, false], ['waiting', null, false, false]]);
  });

  it('the guess: build estimates (a range counts as its middle) plus the suite once; any item without one = none', () => {
    const est = (b: [number, number], s: [number, number]) => ({ raw: '', ok: true, build: { min: b[0], max: b[1] }, suite: { min: s[0], max: s[1] } });
    const data = { projects: [{ repo: 'gauntlet', planned: [{ items: [{ id: 'GT-63', estimate: est([40, 60], [5, 5]) }, { id: 'GT-64', estimate: est([10, 10], [4, 6]) }, { id: 'GT-65', estimate: null }] }] }] } as unknown as Data;
    expect(batchGuess(data, { repo: 'gauntlet', letter: 'Q', ids: ['GT-63', 'GT-64'] })).toBe(65); // 50 + 10 + 5
    expect(batchGuess(data, { repo: 'Gauntlet', letter: null, ids: ['GT-63'] })).toBe(55);
    expect(batchGuess(data, { repo: 'gauntlet', letter: 'Q', ids: ['GT-63', 'GT-65'] })).toBeNull();
    expect(batchGuess(data, { repo: 'gauntlet', letter: 'Q', ids: ['GT-99'] })).toBeNull();
    expect(batchGuess(data, { repo: 'nope', letter: null, ids: ['X-1'] })).toBeNull();
  });
});

describe('the Runner page maths', () => {
  it('finished batches only: they fill their share for sure', () => {
    const s = five('waiting');
    const p = runProgress(s, new Date(at('02:00')));
    expect(p.mode).toBe('minutes');
    expect(p.fill).toBeCloseTo(75 / 200);
    expect(p.barText).toBe('2 of 5 batches done · about 37%');
    expect(p.leftText).toBe('About 125 min left · should end around 04:05 (a guess)');
    expect(p.rows[0]).toMatchObject({ mark: '✓', fill: 1, words: 'built v1.156.0 · took 37 min (guess was 45)' });
    expect(p.rows[3]).toMatchObject({ mark: '', fill: 0, words: 'waiting · guess 40 min' });
    expect(p.rows[4]!.name).toBe('boardkit BD-9');
    expect(p.rows[2]!.name).toBe('gauntlet Batch Q · GT-63, GT-64');
  });

  it('one building: under its guess it fills by the clock', () => {
    const p = runProgress(five(), new Date(at('02:30'))); // 30 of 60 min
    expect(p.rows[2]).toMatchObject({ mark: '▶', fill: 0.5, over: false, words: 'building · 30 min so far (since 02:00) · guess 60 min' });
    expect(p.fill).toBeCloseTo((75 + 30) / 200);
    expect(p.barText).toBe('2 of 5 batches done · about 52%');
    expect(p.leftText).toBe('About 95 min left · should end around 04:05 (a guess)');
  });

  it('at its guess and over it: the bar waits at 95%, warning, "over the guess by N min"; never 100% before the report', () => {
    const atGuess = runProgress(five(), new Date(at('03:00')));
    expect(atGuess.rows[2]).toMatchObject({ fill: 0.95, over: false });
    const over = runProgress(five(), new Date(at('03:14')));
    expect(over.rows[2]).toMatchObject({ fill: 0.95, over: true, words: 'building · 74 min so far (since 02:00) · guess 60 min · over the guess by 14 min' });
    expect(over.fill).toBeCloseTo((75 + 57) / 200);
    expect(over.leftText).toBe('About 65 min left · should end around 04:19 (a guess)');
  });

  it('a batch with no guess: no end time, it says which batch has none', () => {
    const s = five();
    s.lines[3]!.guess = null;
    const p = runProgress(s, new Date(at('02:30')));
    expect(p.leftText).toBe('No guess: footykit Batch J has no time estimate.');
    expect(p.rows[3]!.words).toBe('waiting · no guess');
    // its share of the bar is the average guess, so the others still add up
    expect(p.fill).toBeCloseTo((75 + 30) / (200 - 40 + 40));
  });

  it('an ended run with a stopped batch: the bar stops where it stopped and names it', () => {
    const s = run(
      [
        line('calendarkit', 'S', ['CK-101'], 'built', '1.156.0', 45, 37),
        line('calendarkit', 'K', ['CK-34'], 'stopped', 'Tests failed in the parser.', 30, 41),
        line('boardkit', null, ['BD-9'], 'not reached', 'calendarkit stopped at …', 25),
      ],
      { state: 'ended', endedAt: at('03:00'), updatedAt: at('03:00') },
    );
    const p = runProgress(s, new Date(at('04:00')));
    expect(p.phase).toBe('ended');
    expect(p.barText).toBe('1 of 3 batches done · about 45%');
    expect(p.leftText).toBeNull();
    expect(p.stoppedText).toBe('The run stopped at calendarkit Batch K.');
    expect(p.rows[1]).toMatchObject({ mark: '■', fill: 0, words: 'This batch stopped · the run ended here · took 41 min (guess was 30)' });
    expect(p.needsYou).toBe('1 batch stopped and needs you: calendarkit Batch K');
    expect(p.rows[2]!.words).toBe('not reached: calendarkit stopped at …');
  });

  it('an ended run where every batch was built or skipped is 100%', () => {
    const s = run([line('a', 'A', ['A-1'], 'built', '1.0.0', 20, 18), line('a', 'B', ['A-2'], 'skipped', 'already built (v0.9.0).', 10, 0)], { state: 'ended', endedAt: at('03:00') });
    const p = runProgress(s, new Date(at('03:00')));
    expect(p.barText).toBe('2 of 2 batches done · 100%');
    expect(p.fill).toBe(1);
    expect(p.stoppedText).toBeNull();
    expect(p.rows[1]).toMatchObject({ mark: '–', fill: 1, words: 'skipped: already built (v0.9.0).' });
  });

  it('an old file without minutes: batches only, no clock movement, no end time', () => {
    const s = run([
      line('a', 'A', ['A-1'], 'built', '1.0.0'),
      line('a', 'B', ['A-2'], 'built', '1.0.1'),
      line('a', 'C', ['A-3'], 'skipped', null),
      line('a', 'D', ['A-4'], 'building', at('02:00')),
      line('a', 'E', ['A-5'], 'waiting', null),
    ]);
    const p = runProgress(s, new Date(at('02:50')));
    expect(p.mode).toBe('count');
    expect(p.barText).toBe('3 of 5 batches done · 60%');
    expect(p.leftText).toBeNull();
    expect(p.rows[3]).toMatchObject({ fill: 0, over: false, words: 'building · 50 min so far (since 02:00)' });
    expect(p.rows[4]!.words).toBe('waiting');
    expect(p.rows[0]!.words).toBe('built v1.0.0');
  });

  it('a stale run: no end-time guess (the runner may be gone)', () => {
    const p = runProgress(five(), new Date(at('05:30'))); // updated 02:00, limit 180 + 10
    expect(p.phase).toBe('stale');
    expect(p.leftText).toBeNull();
  });
});

describe('BL-65: a cut-off run on the Runner page', () => {
  it('the bar stops where it was cut off and names it; the cut-off row says how to go on; no end-time guess', () => {
    const s = cutOffStatus(five(), at('09:00'))!;
    const p = runProgress(s, new Date(at('09:01')));
    expect(p.phase).toBe('cut off');
    expect(p.leftText).toBeNull();
    expect(p.stoppedText).toBe('The run was cut off at gauntlet Batch Q.');
    expect(p.rows[2]).toMatchObject({ kind: 'cut off', mark: '✗', fill: 0, words: 'cut off (building since 02:00). Start the runner to go on: it builds this again first.' });
    expect(p.rows[3]!.words).toBe('not reached');
    expect(p.barText).toBe('2 of 5 batches done · about 37%');
  });

  it('a row built again after the cut-off says so', () => {
    const s = five();
    s.lines[2]!.continued = true;
    expect(runProgress(s, new Date(at('02:10'))).rows[2]!.words).toBe('building · 10 min so far (since 02:00) · guess 60 min · continued after a cut-off');
  });
});
