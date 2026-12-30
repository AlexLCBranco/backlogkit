// BL-63: the Runner page's maths (src/runProgress.ts) and RUNNER_STATUS.md's minutes (lib/runner-status.mjs).
import { describe, expect, it } from 'vitest';
import { cutOffStatus, parseRunnerStatus, runnerStatusText, type RunnerStatus, type StatusLine } from '../lib/runner-status.mjs';
import { parseBuiltDays } from '../lib/lists.mjs';
import { runProgress, usualMinutes } from '../src/runProgress';
import { batchGuess, lifeNote, lifeSentence, lineMark, longCheckSentence } from '../src/runStatus';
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
    expect(p.endText).toBe('Should end around 04:05 · about 2 h 05 min left (a guess)');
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
    expect(p.endText).toBe('Should end around 04:05 · about 1 h 35 min left (a guess)');
  });

  it('at its guess and over it: the bar waits at 95%, warning, "over the guess by N min"; never 100% before the report', () => {
    const atGuess = runProgress(five(), new Date(at('03:00')));
    expect(atGuess.rows[2]).toMatchObject({ fill: 0.95, over: false });
    const over = runProgress(five(), new Date(at('03:14')));
    expect(over.rows[2]).toMatchObject({ fill: 0.95, over: true, words: 'building · 74 min so far (since 02:00) · guess 60 min · over the guess by 14 min' });
    expect(over.fill).toBeCloseTo((75 + 57) / 200);
    expect(over.endText).toBe('Should end around 04:19 · about 1 h 05 min left (a guess)');
  });

  it('a batch with no guess: the end time is still there, and says which batch is not in it', () => {
    const s = five();
    s.lines[3]!.guess = null;
    const p = runProgress(s, new Date(at('02:30')));
    expect(p.endText).toBe('At least: should end around 03:25 · about 55 min left (a guess) · not counting footykit Batch J: no time known');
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
    expect(p.endText).toBe('Ended 03:00 · took 2 h 00 min (the first guess was 1 h 40)');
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
    expect(p.endText).toBeNull();
    expect(p.rows[3]).toMatchObject({ fill: 0, over: false, words: 'building · 50 min so far (since 02:00)' });
    expect(p.rows[4]!.words).toBe('waiting');
    expect(p.rows[0]!.words).toBe('built v1.0.0');
  });

  it('a stale run: no end-time guess (the runner may be gone)', () => {
    const p = runProgress(five(), new Date(at('05:30'))); // updated 02:00, limit 180 + 10
    expect(p.phase).toBe('stale');
    expect(p.endText).toBeNull();
  });
});

describe('BL-89: when the whole run should end', () => {
  const built = (repo: string, took: string[]) => ({ projects: [{ repo, built: parseBuiltDays(`# Built\n\n## 2026-12-16\n${took.map((t, n) => `- XX-${n + 1} — Thing (v1.0.${n})${t && ` (took ${t})`}\n`).join('')}`) }] }) as unknown as Data;
  const end = (s: RunnerStatus, hhmm: string, data?: Data) => runProgress(s, new Date(at(hhmm)), undefined, undefined, data).endText;
  const without = (n = 3) => {
    const s = five();
    s.lines[n]!.guess = null;
    return s;
  };

  it("a repo's usual: the average of its newest 10 measured times; lines with none do not count", () => {
    const data = built('footykit', ['40 min, suite 5 min', '', '50 min, suite 5 min']);
    expect(usualMinutes(data, 'FootyKit')).toBe(45);
    expect(usualMinutes(data, 'footykit', ['XX-1'])).toBe(50);
    expect(usualMinutes(built('footykit', [...Array(10).fill('20 min, suite 1 min'), '500 min, suite 1 min']), 'footykit')).toBe(20);
    expect(usualMinutes(built('footykit', ['']), 'footykit')).toBeNull();
    expect(usualMinutes(data, 'nope')).toBeNull();
    expect(usualMinutes(undefined, 'footykit')).toBeNull();
  });

  it('a batch with no estimate counts as its repo\'s usual, and the line says so', () => {
    const data = built('footykit', ['40 min, suite 5 min', '50 min, suite 5 min']);
    expect(end(without(), '02:30', data)).toBe("Should end around 04:10 · about 1 h 40 min left (a guess) · counting footykit Batch J as 45 min, its repo's usual"); // 30 + 45 + 25
    const two = without();
    two.lines[4]!.guess = null; // boardkit has no measured batch
    expect(end(two, '02:30', data)).toBe("At least: should end around 03:45 · about 1 h 15 min left (a guess) · counting footykit Batch J as 45 min, its repo's usual · not counting boardkit BD-9: no time known");
  });

  it('the batch being built, with no estimate, counts what is left of the usual', () => {
    expect(end(without(2), '02:30', built('gauntlet', ['50 min, suite 5 min']))).toBe("Should end around 03:55 · about 1 h 25 min left (a guess) · counting gauntlet Batch Q as 50 min, its repo's usual"); // 20 + 40 + 25
  });

  it('every minute and second: the end time never goes back; past the guess it moves with the clock', () => {
    const s = five('building', new Date('2026-12-17T02:00:30').toISOString());
    let last = '';
    for (let sec = 60; sec < 80 * 60; sec += 10) {
      const t = /around (\d\d:\d\d)/.exec(runProgress(s, new Date(new Date(at('02:00')).getTime() + sec * 1000)).endText!)![1]!;
      expect(t >= last, `${t} after ${last}`).toBe(true);
      last = t;
    }
    expect(end(s, '03:00')).toContain('around 04:05');
    expect(end(s, '03:20')).toContain('around 04:25');
  });

  it('full-check waits seen in this run count for every waiting batch', () => {
    const s = five();
    s.lines[0]!.waited = 20;
    s.lines[1]!.waited = 10; // 15 on average, for 2 waiting batches
    expect(end(s, '02:30')).toBe('Should end around 04:35 · about 2 h 05 min left (a guess)');
  });

  it('over: when it ended, how long it took, and the guess it started with', () => {
    const s = without();
    s.lines.forEach((l) => Object.assign(l, { state: 'built', detail: '1.0.0' }));
    Object.assign(s, { state: 'ended', startedAt: at('01:00'), endedAt: at('08:02') });
    expect(end(s, '09:00', built('footykit', ['50 min, suite 5 min']))).toBe('Ended 08:02 · took 7 h 02 min (the first guess was 3 h 30)');
    expect(end(s, '09:00')).toBe('Ended 08:02 · took 7 h 02 min (the first guess was at least 2 h 40)');
    s.lines.forEach((l) => (l.guess = null));
    expect(end(s, '09:00')).toBe('Ended 08:02 · took 7 h 02 min');
  });
});

describe('BL-65: a cut-off run on the Runner page', () => {
  it('the bar stops where it was cut off and names it; the cut-off row says how to go on; no end-time guess', () => {
    const s = cutOffStatus(five(), at('09:00'))!;
    const p = runProgress(s, new Date(at('09:01')));
    expect(p.phase).toBe('cut off');
    expect(p.endText).toBeNull();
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

describe('standing in line for the full check (BL-78)', () => {
  const NOW = new Date(at('02:57'));
  const inLine = (over: Partial<StatusLine> = {}) => {
    const s = five('building', at('02:00'));
    s.updatedAt = at('02:50');
    s.saveEveryMinutes = 10;
    s.lastSignAt = at('02:23');
    s.fullCheck = { repo: 'gauntlet', since: at('02:09') };
    s.lines[2] = { ...s.lines[2]!, guess: 28, waited: 14, waitingSince: at('02:23'), waitingFor: 'gauntlet', ...over };
    return s;
  };

  it('its own state: who has the check, the minutes in line and the build time; "over the guess" counts building only', () => {
    const p = runProgress(inLine(), NOW);
    expect(p.rows[2]).toMatchObject({ kind: 'building', inLine: true, mark: '⧗', over: false, words: 'waiting for the full check · gauntlet has it · 34 min in line · built for 9 min · guess 28 min' });
    expect(p.rows[2]!.fill).toBeCloseTo(9 / 28);
    expect(p.endText).toBe('Should end around 04:30 · about 1 h 33 min left (a guess)'); // 19 + 40 + 25, and the 14 min waited over 3 batches, for the 2 waiting ones
    expect(runProgress(inLine({ waited: 0, guess: 5 }), NOW).rows[2]).toMatchObject({ over: true, words: expect.stringContaining('built for 23 min · guess 5 min · over the guess by 18 min') });
    expect(runProgress(inLine({ waitingFor: undefined }), NOW).rows[2]!.words).toContain('waiting for the full check · 34 min in line');
  });

  it('after the wait: building again, the wait said beside it; a finished batch says both', () => {
    const s = inLine({ waited: 48 });
    delete s.lines[2]!.waitingSince;
    delete s.lines[2]!.waitingFor;
    expect(runProgress(s, NOW).rows[2]).toMatchObject({ inLine: false, over: false, words: 'building · 9 min so far (since 02:00) · waited 48 min for the full check · guess 28 min' });
    s.lines[2] = { ...s.lines[2]!, state: 'built', detail: '1.2.0', took: 9 };
    expect(runProgress(s, NOW).rows[2]!.words).toBe('built v1.2.0 · took 9 min (guess was 28) · waited 48 min for the full check');
  });

  it('the Run list box: the mark and the sentence; the file keeps it all, and a cut-off run forgets who had the check', () => {
    const s = inLine();
    expect(lineMark(s, s.lines[2]!.entry, NOW)).toMatchObject({ mark: '⧗', inLine: true, building: true, text: 'waiting for the full check · gauntlet has it · 34 min in line' });
    expect(lifeSentence(s, NOW)).toBe('gauntlet · Batch Q is waiting for the full check · gauntlet has it · 34 min in line · built for 9 min.');
    expect(lifeNote(s)).toContain('Only one runs on the PC at a time');
    expect(parseRunnerStatus(runnerStatusText(s))).toEqual(s);
    const cut = parseRunnerStatus(runnerStatusText(cutOffStatus(s)!))!;
    expect(cut.fullCheck).toBeUndefined();
    expect(cut.lines[2]).toMatchObject({ state: 'cut off', waited: 14 });
    // never anything but a repo's name
    expect(runnerStatusText({ ...s, fullCheck: { repo: 'C:\\Users\\me', since: at('02:09') } })).not.toContain('Users');
  });

  it('a full check that runs longer than 30 min is named, as of the last report', () => {
    expect(longCheckSentence(inLine(), NOW)).toBe("gauntlet's full check has been running 41 min.");
    expect(longCheckSentence({ ...inLine(), fullCheck: { repo: 'gauntlet', since: at('02:20') } }, NOW)).toBeNull(); // 30, not longer
    expect(longCheckSentence({ ...inLine(), state: 'ended', endedAt: at('02:55') }, NOW)).toBeNull();
    expect(longCheckSentence(five(), NOW)).toBeNull();
  });
});

describe('skipped at first, built at the end (BL-79)', () => {
  it('the row, the list mark and a stop say so; a stop of an earlier line knows the runner went on', () => {
    const s = five();
    s.lines[0] = { ...s.lines[0]!, late: true };
    s.lines[4] = { ...s.lines[4]!, state: 'stopped', detail: 'No.' };
    s.lines[2]!.state = 'built';
    s.lines[2]!.detail = '1.0.0';
    s.lines[3]!.state = 'built';
    s.lines[3]!.detail = '1.0.0';
    const NOW = new Date(at('02:30'));
    expect(runProgress(s, NOW).rows[0]!.words).toBe('Skipped at first · folder was ready at the end · built v1.156.0 · took 37 min (guess was 45)');
    expect(lineMark(s, s.lines[0]!.entry, NOW)!.text).toBe('Skipped at first · folder was ready at the end · built (v1.156.0)');
    expect(runProgress(s, NOW).rows[4]!.words).toMatch(/^This batch stopped · the runner went on to the next one/);
    s.lines[0] = { ...s.lines[0]!, state: 'stopped', detail: 'No.' };
    expect(runProgress(s, NOW).rows[0]!.words).toMatch(/^Skipped at first · folder was ready at the end · This batch stopped · the run ended here/);
    expect(parseRunnerStatus(runnerStatusText(s))).toEqual(s);
  });
});
