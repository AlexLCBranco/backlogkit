// BL-85: a stopped batch of a run that has ended says it is from the last run and what happens next (src/lastStop.ts).
import { describe, expect, it } from 'vitest';
import { runnerStatusText, type RunnerStatus, type StatusLine } from '../lib/runner-status.mjs';
import { dayTime, lastStop } from '../src/lastStop';
import { runProgress } from '../src/runProgress';
import { lineMark } from '../src/runStatus';
import { BATCH_FILES, batchData } from './batch-fixtures';

const ENDED = new Date('2026-12-17T02:15:00');
const NOW = new Date('2026-12-17T12:00:00');
const stopped = (repo: string, letter: string | null, ids: string[], over: Partial<StatusLine> = {}): StatusLine => ({ entry: { repo, letter, ids }, state: 'stopped', detail: 'No.', ...over });
const run = (lines: StatusLine[], over: Partial<RunnerStatus> = {}): RunnerStatus => ({ state: 'ended', startedAt: new Date('2026-12-17T01:00:00').toISOString(), updatedAt: ENDED.toISOString(), endedAt: ENDED.toISOString(), timeoutMinutes: 180, lines, ...over });
const A = stopped('alpha', 'A', ['AL-1', 'AL-2']);
/** The label of the run's first line, with the status file and the lists read as the site reads them. */
async function label(list: string[], s: RunnerStatus, now = NOW, files: Record<string, Record<string, string>> = {}) {
  const data = await batchData({ ...BATCH_FILES, ...files, backlogkit: { 'RUN_LIST.md': `# Run list\n\n${list.map((l) => `- ${l}`).join('\n')}\n`, 'RUNNER_STATUS.md': runnerStatusText(s) } });
  return lastStop(data, data.runnerStatus!, data.runnerStatus!.lines[0]!, now);
}
const LA = 'alpha Batch A: AL-1, AL-2';

describe('BL-85: the label of an old stop', () => {
  it('a start now would build it: tried again, a plain note; the old sentence is kept for the fold', async () => {
    expect(await label([LA], run([A]))).toEqual({
      text: 'Stopped in the last run (today 02:15) · the runner will try it again',
      short: 'Stopped in the last run (today 02:15) · the runner will try it again',
      was: 'This batch stopped · the run ended here',
      asks: [],
      warn: false,
      again: true,
    });
    expect((await label([LA], run([A, { ...A, entry: { repo: 'beta', letter: 'A', ids: ['BE-1'] }, state: 'built', detail: '1.0.0' }])))!.was).toBe('This batch stopped · the runner went on to the next one');
  });

  it('it asks the owner: the question, as a warning, with its card', async () => {
    expect(await label(['gamma Batch A: GA-1'], run([stopped('gamma', 'A', ['GA-1'])]))).toMatchObject({
      text: 'Stopped in the last run (today 02:15) · Waiting on your answer: big or small?',
      short: 'Stopped in the last run (today 02:15) · waiting on your answer',
      asks: [{ id: 'GA-1', card: 'stuck-gamma-GA-1' }],
      warn: true,
    });
  });

  it('a batch where one item asks and another can be built says both', async () => {
    expect(await label(['alpha Batch B: AL-4'], run([stopped('alpha', 'B', ['AL-4'])]))).toMatchObject({ text: 'Stopped in the last run (today 02:15) · the runner will try it again · Waiting on your answer: which colour should it be?', warn: true });
  });

  it('every item is blocked: skipped; but tried again when lines above it free it', async () => {
    const s = run([stopped('beta', 'A', ['BE-1', 'BE-2'])]);
    expect(await label(['beta Batch A: BE-1, BE-2'], s)).toMatchObject({ text: 'Stopped in the last run (today 02:15) · stuck, it will be skipped', warn: false });
    expect((await label([LA, 'alpha Batch B: AL-4', 'beta Batch A: BE-1, BE-2'], s))!.text).toBe('Stopped in the last run (today 02:15) · the runner will try it again');
  });

  it('work left on the PC is still said, as a warning, in place of "try it again"', async () => {
    expect(await label([LA], run([{ ...A, notBuilt: ['AL-1', 'AL-2'], builtIds: [], left: { commits: 1, ids: ['AL-1'], files: [] } }]))).toMatchObject({ text: 'Stopped in the last run (today 02:15) · AL-1 is committed on this PC but not pushed', warn: true });
  });

  it('not in the plan any more, or built since: only when it stopped (the line says the rest itself)', async () => {
    expect((await label(['alpha Batch Z: AL-90'], run([stopped('alpha', 'Z', ['AL-90'])])))!.text).toBe('Stopped in the last run (today 02:15)');
    expect((await label(['delta Batch A: DE-1'], run([stopped('delta', 'A', ['DE-1'])])))!.text).toBe('Stopped in the last run (today 02:15)');
  });

  it('today, yesterday, then the date', () => {
    expect(dayTime(ENDED.toISOString(), NOW)).toBe('today 02:15');
    expect(dayTime(ENDED.toISOString(), new Date('2026-12-18T00:01:00'))).toBe('yesterday 02:15');
    expect(dayTime(ENDED.toISOString(), new Date('2026-12-20T09:00:00'))).toBe('2026-12-17 02:15');
  });

  it("a run still going, a batch off the list and a line that did not stop keep today's text", async () => {
    const going = run([A, { ...A, entry: { repo: 'alpha', letter: null, ids: ['AL-5'] }, state: 'waiting', detail: null }], { state: 'running', endedAt: null });
    expect(await label([LA], going, ENDED)).toBeNull();
    expect(lineMark(going, A.entry, ENDED)!.text).toBe('This batch stopped · the runner went on to the next one');
    expect(runProgress(going, ENDED).rows[0]!.words).toMatch(/^This batch stopped · the runner went on to the next one/);
    expect(await label(['alpha AL-5'], run([A]))).toBeNull();
    expect(await label([LA], run([{ ...A, state: 'not reached' }]))).toBeNull();
  });
});
