// BL-62: RUNNER_STATUS.md (lib/runner-status.mjs), what the Run list box says about it (src/runStatus.ts), the page's
// polling (src/poll.ts), and the build skip for a status-only commit.
import { describe, expect, it, vi } from 'vitest';
import { parseRunnerStatus, runnerStatusText, type RunnerStatus } from '../lib/runner-status.mjs';
import { cutOffSentence, endedSentence, lifeNote, lifeSentence, lineMark, runPhase, runningSentence, staleMinutes, staleSentence, when } from '../src/runStatus';
import { cutOffStatus } from '../lib/runner-status.mjs';
import { startPolling, takeNews } from '../src/poll';
import { onlyRunList } from '../scripts/ignore-build.mjs';
import { changesNeedBump } from '../scripts/check-version';
import { BATCH_FILES, batchData } from './batch-fixtures';
import type { Data } from '../src/types';

const at = (hhmm: string, day = '2026-12-16') => new Date(`${day}T${hhmm}:00`).toISOString(); // local time
const e = (repo: string, letter: string | null, ...ids: string[]) => ({ repo, letter, ids });
const status = (over: Partial<RunnerStatus> = {}): RunnerStatus => ({
  state: 'running',
  startedAt: at('00:30'),
  updatedAt: at('00:31'),
  endedAt: null,
  timeoutMinutes: 180,
  lines: [
    { entry: e('bettracker', 'L', 'BT-1'), state: 'built', detail: '2.4.0' },
    { entry: e('selfchat', 'A', 'SC-1'), state: 'skipped', detail: 'already built (v1.0.0).' },
    { entry: e('footykit', 'J', 'FK-76', 'FK-77'), state: 'building', detail: at('00:31') },
    { entry: e('boardkit', null, 'BD-9'), state: 'waiting', detail: null },
  ],
  ...over,
});

describe('RUNNER_STATUS.md', () => {
  it('written and read back the same; nothing that is not a name, ID, version, time or fixed word', () => {
    const s = status();
    const text = runnerStatusText(s);
    expect(text).toContain('Run: running\nStarted: ');
    expect(text).toContain('\n- footykit Batch J: FK-76, FK-77 → building: ');
    expect(text).toContain('\n- boardkit BD-9 → waiting\n');
    expect(parseRunnerStatus(text)).toEqual(s);
    expect(parseRunnerStatus(text.replace(/\n/g, '\r\n'))).toEqual(s);
    expect(parseRunnerStatus(null)).toBeNull();
    expect(parseRunnerStatus('# nothing\n')).toBeNull();
    // a version that is not a version, and a reason with a path, are never written as they are
    const odd = runnerStatusText(status({ lines: [{ entry: e('a', 'A', 'A-1'), state: 'built', detail: 'C:\\x' }, { entry: e('a', 'B', 'A-2'), state: 'stopped', detail: 'failed in C:\\Users\\me\\a\\b.ts' }] }));
    expect(odd).toContain('- a Batch A: A-1 → built\n');
    expect(odd).toContain('- a Batch B: A-2 → stopped: failed in (a path)\n');
  });

  it('a commit that only changes it does not redeploy the site, run CI or need a version bump', () => {
    expect(onlyRunList(['RUNNER_STATUS.md'])).toBe(true);
    expect(onlyRunList(['RUNNER_STATUS.md', 'src/App.tsx'])).toBe(false);
    expect(changesNeedBump(['RUNNER_STATUS.md'])).toBe(false);
  });

  it('the loader reads it into the /api/projects answer (null when there is none)', async () => {
    const text = runnerStatusText(status());
    const d = await batchData({ ...BATCH_FILES, backlogkit: { 'RUNNER_STATUS.md': text } });
    expect(d.runnerStatus).toEqual(status());
    expect((await batchData()).runnerStatus).toBeNull();
  });
});

describe('what the Run list box says (src/runStatus.ts)', () => {
  const now = new Date(at('00:33'));
  it('running: which batch, of how many, since when, and the last report time (never "live")', () => {
    expect(runPhase(status(), now)).toBe('running');
    expect(runningSentence(status(), now)).toBe('The runner is working: batch 3 of 4 · footykit Batch J · started 00:31. Last report 00:31.');
    const between = status({ lines: status().lines.map((l) => (l.state === 'building' ? { ...l, state: 'built' as const, detail: '0.87.0' } : l)) });
    expect(runningSentence(between, now)).toBe('The runner is working: 3 of 4 done, the next one is starting. Last report 00:31.');
    expect(runningSentence(status(), now)).not.toMatch(/live/i);
  });

  it('a "running" report older than the session time limit + 10 min: no word since, start it again', () => {
    const s = status({ timeoutMinutes: 20 });
    expect(runPhase(s, new Date(at('01:00')))).toBe('running'); // 29 min: inside 20 + 10
    expect(runPhase(s, new Date(at('01:02')))).toBe('stale'); // 31 min
    expect(staleSentence(s, new Date(at('01:02')))).toBe('No word from the runner since 00:31. It may have been closed. If its window is gone, start it again.');
  });

  it('ended: one sentence with what was built, stopped (which), skipped and not reached', () => {
    const s = status({
      state: 'ended',
      endedAt: at('02:10'),
      lines: [
        ...Array.from({ length: 9 }, (_, n) => ({ entry: e('x', String.fromCharCode(65 + n), `X-${n + 1}`), state: 'built' as const, detail: '1.0.0' })),
        { entry: e('calendarkit', 'K', 'CK-1'), state: 'stopped', detail: 'Tests failed.' },
        { entry: e('calendarkit', 'L', 'CK-2'), state: 'not reached', detail: null },
      ],
    });
    expect(runPhase(s, now)).toBe('ended');
    expect(endedSentence(s, new Date(at('09:00')))).toBe('Last run ended 02:10: 9 built, 1 stopped (calendarkit Batch K), 1 not reached.');
    expect(endedSentence(s, new Date(at('09:00', '2026-12-17')))).toBe('Last run ended yesterday 02:10: 9 built, 1 stopped (calendarkit Batch K), 1 not reached.');
    expect(when(at('02:10', '2026-12-10'), new Date(at('09:00')))).toBe('2026-12-10 02:10');
  });

  it('one mark per list line: ✓ built (version), ▶ building now, ■ stopped (its last line on hover), – skipped (why on hover), none when waiting', () => {
    const s = status({ lines: [...status().lines, { entry: e('rk', 'M', 'RK-1'), state: 'stopped', detail: 'Tests failed.' }] });
    expect(lineMark(s, e('bettracker', 'L', 'BT-1', 'BT-2'), now)).toMatchObject({ mark: '✓', text: 'built (v2.4.0)', done: true });
    expect(lineMark(s, e('footykit', 'J', 'FK-76'), now)).toMatchObject({ mark: '▶', text: 'building now (since 00:31)', building: true });
    expect(lineMark(s, e('rk', 'M', 'RK-1'), now)).toMatchObject({ mark: '■', text: 'This batch stopped · the run ended here', title: "The session's last words: Tests failed.", done: true });
    expect(lineMark(s, e('selfchat', 'A', 'SC-1'), now)).toMatchObject({ mark: '–', text: 'skipped', title: 'Skipped: already built (v1.0.0).' });
    expect(lineMark(s, e('boardkit', null, 'BD-9'), now)).toBeNull();
    expect(lineMark(s, e('other', 'A', 'O-1'), now)).toBeNull();
  });

  it('BL-65: a cut-off run: one sentence with when and which batch, and how to go on; its line is marked cut off and can be moved', () => {
    const cut = cutOffStatus(status(), at('09:00'))!;
    expect(runPhase(cut, new Date(at('09:01')))).toBe('cut off');
    expect(cutOffSentence(cut, new Date(at('09:01')))).toBe('The last run was cut off at 00:31 (the PC went off or the runner was closed) while building footykit Batch J. Start the runner to go on.');
    const between = cutOffStatus(status({ lines: status().lines.filter((l) => l.state !== 'building') }), at('09:00'))!;
    expect(cutOffSentence(between, new Date(at('09:01')))).toBe('The last run was cut off at 00:31 (the PC went off or the runner was closed). Start the runner to go on.');
    expect(lineMark(cut, e('footykit', 'J', 'FK-76'), now)).toMatchObject({ mark: '✗', text: 'cut off', done: false, building: false });
    expect(lineMark(cut, e('boardkit', null, 'BD-9'), now)).toBeNull(); // not reached: no mark
  });

  it('BL-65: a line the next run builds again says "continued after a cut-off"', () => {
    const lines = status().lines.map((l) => (l.state === 'building' ? { ...l, continued: true } : l));
    const s = status({ lines });
    expect(lineMark(s, e('footykit', 'J', 'FK-76'), now)).toMatchObject({ text: 'building now (since 00:31), continued after a cut-off' });
    expect(runningSentence(s, now)).toBe('The runner is working: batch 3 of 4 · footykit Batch J (continued after a cut-off) · started 00:31. Last report 00:31.');
    const built = status({ lines: lines.map((l) => (l.continued ? { ...l, state: 'built' as const, detail: '0.87.0' } : l)) });
    expect(lineMark(built, e('footykit', 'J', 'FK-76'), now)).toMatchObject({ mark: '✓', text: 'built (v0.87.0), continued after a cut-off' });
    expect(parseRunnerStatus(runnerStatusText(built))).toEqual(built);
  });
});

describe('the page asks for news while the runner works (src/poll.ts)', () => {
  const fakeDoc = () => {
    const handlers: (() => void)[] = [];
    return { hidden: false, addEventListener: (_: string, h: () => void) => handlers.push(h), removeEventListener: () => {}, fire: () => handlers.forEach((h) => h()) };
  };

  it('once a minute at most; none while the tab is hidden; once at once when it comes back after a minute; none after stop', () => {
    vi.useFakeTimers();
    try {
      const doc = fakeDoc();
      const ask = vi.fn();
      const stop = startPolling(ask, 60_000, doc as unknown as Document, () => Date.now());
      vi.advanceTimersByTime(59_000);
      expect(ask).toHaveBeenCalledTimes(0);
      vi.advanceTimersByTime(1_000);
      expect(ask).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(60_000 * 5);
      expect(ask).toHaveBeenCalledTimes(6); // 6 in 6 minutes: 60 an hour at most
      doc.hidden = true;
      doc.fire();
      vi.advanceTimersByTime(60_000 * 10);
      expect(ask).toHaveBeenCalledTimes(6); // hidden: nothing
      doc.hidden = false;
      doc.fire();
      expect(ask).toHaveBeenCalledTimes(7); // back after 10 min: one at once
      doc.fire();
      expect(ask).toHaveBeenCalledTimes(7); // not twice
      stop();
      vi.advanceTimersByTime(60_000 * 10);
      expect(ask).toHaveBeenCalledTimes(7);
    } finally {
      vi.useRealTimers();
    }
  });

  it('takes only the runner’s status and check from the answer, and only when newer: the lists the owner just changed stay', () => {
    const base = { projects: [], runList: { file: true, entries: [e('a', 'A', 'A-1')], bad: [] }, runnerStatus: status(), runnerCheck: { checkedAt: at('00:01'), model: null, modelState: null, listed: [], button: false, repos: [] } } as unknown as Data;
    const fresh = { ...base, runList: { file: true, entries: [], bad: [] }, runnerStatus: status({ updatedAt: at('00:40') }), runnerCheck: { ...base.runnerCheck!, checkedAt: at('00:08') } } as Data;
    const got = takeNews(base, fresh);
    expect(got.runList).toBe(base.runList);
    expect(got.runnerStatus!.updatedAt).toBe(at('00:40'));
    expect(got.runnerCheck!.checkedAt).toBe(at('00:08'));
    const older = { ...fresh, runnerStatus: status({ updatedAt: at('00:20') }), runnerCheck: { ...base.runnerCheck!, checkedAt: at('00:00') } } as Data;
    expect(takeNews(base, older)).toBe(base);
  });
});

// BL-66: a runner that saves every 10 min while a batch builds, with Claude's last step.
describe('working, stuck or gone (BL-66)', () => {
  const now = new Date(at('00:33'));
  const alive = (over: Partial<RunnerStatus> = {}) => status({ saveEveryMinutes: 10, lastSignAt: at('00:29'), ...over });
  it('the box says what is being built, for how long, and the last sign of life; plainly not live', () => {
    const s = alive({ lines: status().lines.map((l) => (l.state === 'building' ? { ...l, detail: at('00:06') } : l)) });
    expect(lifeSentence(s, now)).toBe('Building footykit · Batch J · 27 min so far · last sign of life 4 min ago.');
    expect(lifeSentence(alive({ lastSignAt: at('00:33') }), now)).toMatch(/last sign of life just now\.$/);
    expect(lifeNote(s)).toBe('This is the runner\'s last report, not a live view: it saves one every 10 min while a batch builds. "Last sign of life" is when Claude last did a step.');
  });
  it('an old status file (no saves between): no such sentence, and "no word" waits as before', () => {
    expect(lifeSentence(status(), now)).toBeNull();
    expect(staleMinutes(status({ timeoutMinutes: 180 }))).toBe(190);
    expect(runPhase(status({ timeoutMinutes: 180 }), new Date(at('01:00')))).toBe('running'); // 29 min, old runner
  });
  it('no report for 25 min: "no word from the runner", with the fix', () => {
    expect(staleMinutes(alive())).toBe(25);
    expect(runPhase(alive(), new Date(at('00:55')))).toBe('running'); // 24 min
    expect(runPhase(alive(), new Date(at('00:57')))).toBe('stale'); // 26 min
    expect(staleSentence(alive(), new Date(at('00:57')))).toBe('No word from the runner since 00:31. It may have been closed. If its window is gone, start it again.');
    expect(lifeSentence(alive({ lines: status().lines.map((l) => (l.state === 'building' ? { ...l, state: 'built' as const, detail: '1.0.0' } : l)) }), now)).toBeNull(); // between batches
  });
});
