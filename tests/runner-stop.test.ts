// BL-67: a batch that stopped no longer reads as "the runner stopped" (src/runnerStop.ts, the status file's per-ID check).
import { describe, expect, it } from 'vitest';
import { MAX_WHY, parseRunnerStatus, runnerStatusText, scrub, type RunnerStatus, type StatusLine } from '../lib/runner-status.mjs';
import { builtSentence, lastWords, needsYouSentence, stopNeeds, stopSentence, STOP_ENDED_HERE, STOP_WENT_ON } from '../src/runnerStop';
import { runProgress } from '../src/runProgress';
import { lineMark, runningSentence } from '../src/runStatus';
import type { Data } from '../src/types';

const at = (hhmm: string) => new Date(`2026-12-17T${hhmm}:00`).toISOString();
const e = (repo: string, letter: string | null, ...ids: string[]) => ({ repo, letter, ids });
const CUT = "…(922), Playwright run locally (271) and the version check all passed. The new Shift + click test fails on the old code. The report is at the top of `REPORTS.md`. **Needs your attention:** - GitHub's";
const stoppedM = (over: Partial<StatusLine> = {}): StatusLine => ({ entry: e('footykit', 'M', 'FK-134', 'FK-135'), state: 'stopped', detail: CUT, guess: null, took: 17, ...over });
const run = (lines: StatusLine[], over: Partial<RunnerStatus> = {}): RunnerStatus => ({ state: 'running', startedAt: at('16:00'), updatedAt: at('18:00'), endedAt: null, timeoutMinutes: 180, lines, ...over });
const goesOn = (m = stoppedM()) =>
  run([
    { entry: e('bettracker', 'C', 'BT-120'), state: 'built', detail: '0.158.0', guess: null, took: 18 },
    m,
    { entry: e('selfchat', 'A', 'SC-46'), state: 'building', detail: at('17:50'), guess: null, took: null },
    { entry: e('calendarkit', 'X', 'CK-108'), state: 'waiting', detail: null, guess: null, took: null },
  ]);
const endsAt = (m = stoppedM()) => run([{ entry: e('bettracker', 'C', 'BT-120'), state: 'built', detail: '0.158.0', guess: null, took: 18 }, m, { entry: e('footykit', 'N', 'FK-136'), state: 'not reached', detail: 'footykit stopped at …', guess: null, took: null }], { state: 'ended', endedAt: at('18:30') });

const item = (id: string, blocked: string | null) => ({ id, title: id, heading: id, body: '', blocked: !!blocked, estimate: null, short: null, blockedNote: blocked ? { text: blocked, date: null } : null, batch: 'M' });
const data = (...items: ReturnType<typeof item>[]) =>
  ({ projects: [{ repo: 'footykit', github: { url: 'https://github.com/AlexLCBranco/footykit', private: false, pushedAt: null, createdAt: null, defaultBranch: 'main', archived: false }, planned: [{ name: 'Ready', kind: 'ready', items }] }] }) as unknown as Pick<Data, 'projects'>;

describe('BL-67: a stopped batch', () => {
  it('point 1: says whether the runner went on or the run ended at it, never a bare "stopped" (Runner page row and Run list mark)', () => {
    const on = goesOn();
    expect(stopSentence(on, on.lines[1]!)).toBe(STOP_WENT_ON);
    expect(STOP_WENT_ON).toBe('This batch stopped · the runner went on to the next one');
    const p = runProgress(on, new Date(at('18:00')));
    expect(p.rows[1]!.words).toBe('This batch stopped · the runner went on to the next one · took 17 min (no guess)');
    expect(lineMark(on, e('footykit', 'M', 'FK-134', 'FK-135'))!.text).toBe(STOP_WENT_ON);

    const ended = endsAt();
    expect(stopSentence(ended, ended.lines[1]!)).toBe(STOP_ENDED_HERE);
    expect(STOP_ENDED_HERE).toBe('This batch stopped · the run ended here');
    expect(runProgress(ended, new Date(at('19:00'))).rows[1]!.words).toBe('This batch stopped · the run ended here · took 17 min (no guess)');
    expect(lineMark(ended, e('footykit', 'M', 'FK-134'))!.text).toBe(STOP_ENDED_HERE);
    // the whole run keeps its own words
    expect(runProgress(ended, new Date(at('19:00'))).stoppedText).toBe('The run stopped at footykit Batch M.');
    for (const s of [on, ended]) expect(runProgress(s, new Date(at('19:00'))).rows[1]!.words).not.toMatch(/^stopped/);
  });

  it('point 2: the status file carries which IDs are built and which are not; an old file names none', () => {
    const s = goesOn(stoppedM({ notBuilt: ['FK-134'], builtIds: ['FK-135'] }));
    const text = runnerStatusText(s);
    expect(text).toContain('- footykit Batch M: FK-134, FK-135 (guess none, took 17 min) [not built: FK-134; built: FK-135] → stopped: ');
    const back = parseRunnerStatus(text)!;
    expect(back.lines[1]).toMatchObject({ notBuilt: ['FK-134'], builtIds: ['FK-135'], state: 'stopped' });
    expect(builtSentence(back.lines[1]!)).toBe('Not built: FK-134. Built: FK-135.');
    // none built: only "not built" is written
    const none = parseRunnerStatus(runnerStatusText(goesOn(stoppedM({ notBuilt: ['FK-134', 'FK-135'], builtIds: [] }))))!;
    expect(builtSentence(none.lines[1]!)).toBe('Not built: FK-134, FK-135.');
    // an old file (today's real line): read as before, no sentence
    const old = parseRunnerStatus(`Run: running\nStarted: ${at('16:00')}\nUpdated: ${at('18:00')}\n- footykit Batch M: FK-134, FK-135 (guess none, took 17 min) → stopped: ${CUT} \n`)!;
    expect(old.lines[0]!.notBuilt).toBeUndefined();
    expect(builtSentence(old.lines[0]!)).toBeNull();
  });

  it('point 3: a not-built item with a Blocked question shows it (with the Answer link); one without points to the report', () => {
    const l = stoppedM({ notBuilt: ['FK-134', 'FK-135'], builtIds: [] });
    const needs = stopNeeds(data(item('FK-134', 'Should Shift + click also pick a range on the phone?'), item('FK-135', null)), l);
    expect(needs[0]).toEqual({ id: 'FK-134', question: 'Should Shift + click also pick a range on the phone?', card: 'stuck-footykit-FK-134', report: 'https://github.com/AlexLCBranco/footykit/blob/main/REPORTS.md' });
    expect(needs[1]).toMatchObject({ id: 'FK-135', question: null, card: null, report: 'https://github.com/AlexLCBranco/footykit/blob/main/REPORTS.md' });
    // a Blocked line that only waits for other items asks nothing: read the report
    expect(stopNeeds(data(item('FK-134', 'waits for calendarkit CK-34')), stoppedM({ notBuilt: ['FK-134'], builtIds: [] }))[0]!.question).toBeNull();
    // no check in the file: nothing is guessed
    expect(stopNeeds(data(item('FK-134', 'Which one?')), stoppedM())).toEqual([]);
  });

  it('point 4: the last words are plain text (no **) and say "(cut short)" when the runner cut them', () => {
    const w = lastWords(CUT.padEnd(MAX_WHY, 'x').slice(0, MAX_WHY))!; // an old runner: cut at 200 with no mark
    expect(w.cut).toBe(true);
    expect(w.text).not.toContain('**');
    expect(w.text).not.toContain('`');
    expect(w.text.endsWith('… (cut short)')).toBe(true);
    // the runner now marks a cut line with "…"
    const long = scrub('a'.repeat(300));
    expect(long.length).toBe(MAX_WHY);
    expect(long.endsWith('…')).toBe(true);
    expect(lastWords(long)!.text).toBe(`${'a'.repeat(MAX_WHY - 1)}… (cut short)`);
    expect(lastWords('Tests failed in the **parser**.')).toEqual({ text: 'Tests failed in the parser.', cut: false });
    expect(lastWords(null)).toBeNull();
  });

  it('point 5: a stopped batch is not counted as done, and one sentence names each that needs you', () => {
    const p = runProgress(goesOn(), new Date(at('18:00')));
    expect(p.barText.startsWith('1 of 4 batches done')).toBe(true);
    expect(p.needsYou).toBe('1 batch stopped and needs you: footykit Batch M');
    const two = goesOn();
    two.lines[3] = { ...stoppedM(), entry: e('calendarkit', 'X', 'CK-108') };
    expect(needsYouSentence(two)).toBe('2 batches stopped and need you: footykit Batch M, calendarkit Batch X');
    expect(needsYouSentence(run([{ entry: e('a', 'A', 'A-1'), state: 'built', detail: '1.0.0' }]))).toBeNull();
  });
});

describe('BL-75: a batch whose question was answered during the run', () => {
  const now = new Date(at('18:00'));
  const withLine = (over: Partial<StatusLine>) => parseRunnerStatus(runnerStatusText(goesOn(stoppedM({ again: true, ...over }))))!;
  const said = (over: Partial<StatusLine>) => {
    const s = withLine(over);
    expect(s.lines[1]!.again).toBe(true); // kept in the file
    return [runProgress(s, now).rows[1]!.words, lineMark(s, s.lines[1]!.entry, now)!.text];
  };
  it('the page’s words for each case', () => {
    expect(said({ state: 'built', detail: '0.90.0', guess: 20, took: 17 })).toEqual(['Answered during the run · built again v0.90.0 · took 17 min (guess was 20)', 'Answered during the run · built again (v0.90.0)']);
    expect(said({ notBuilt: ['FK-134'], builtIds: ['FK-135'] })).toEqual(['Answered during the run · stopped again · took 17 min (no guess)', 'Answered during the run · stopped again']);
    expect(said({ state: 'waiting', detail: null, guess: 20, took: null })).toEqual(['Answered during the run · waiting · guess 20 min', 'Answered during the run · built at the end of this run']);
    expect(said({ state: 'building', detail: at('17:50'), guess: 20, took: null })).toEqual([expect.stringMatching(/^Answered during the run · building · 10 min so far/), expect.stringMatching(/^Answered during the run · building now/)]);
    expect(said({ state: 'not reached', detail: 'Claude Code hit the usage limit.', took: null })).toEqual(['Answered during the run · not reached: Claude Code hit the usage limit.', 'Answered during the run · not reached']);
  });
  it('the time left counts its minutes again; the running sentence says why an earlier line is being built', () => {
    const s = run([stoppedM({ state: 'waiting', detail: null, guess: 20, took: null, again: true }), { entry: e('selfchat', 'A', 'SC-46'), state: 'building', detail: at('17:50'), guess: 30, took: null }]);
    expect(runProgress(s, now).endText).toContain('about 40 min left (a guess)');
    s.lines[0] = stoppedM({ state: 'building', detail: at('17:55'), guess: 20, took: null, again: true });
    s.lines[1]!.state = 'built';
    expect(runningSentence(s, now)).toContain('footykit Batch M (answered during the run)');
  });
  it('the last line stopped, but an answered batch above it was built after it: the runner went on', () => {
    const s = run([stoppedM({ state: 'built', detail: '0.90.0', again: true }), { entry: e('selfchat', 'A', 'SC-46'), state: 'stopped', detail: 'x', guess: null, took: 3 }], { state: 'ended', endedAt: at('18:30') });
    expect(stopSentence(s, s.lines[1]!)).toBe(STOP_WENT_ON);
  });
});
