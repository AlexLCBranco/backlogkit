// BL-55: the run list: RUN_LIST.md's lines (lib/run-list.mjs), what each entry is now (src/runList.ts, shared by the
// page and the runner), and the Vercel step that skips a build for a run-list-only commit (scripts/ignore-build.mjs).
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseRunList, runEntryKey, runListLine, runListText } from '../lib/run-list.mjs';
import { addAll, addEntries, addEntry, byRepo, cantBeBuilt, cantOffSentence, cleanList, leftOut, removeEntries, repoOffSentence, moveEntry, pageBatches, removeEntry, runEntryView, runNowSentence, RUN_NOW_EMPTY, RUN_NOW_NONE, SELF_REFUSAL } from '../src/runList';
import { DEFAULT_SORT } from '../src/sort';
import { BATCH_FILES, batchData } from './batch-fixtures';
import { changedFiles, decide, onlyRunList } from '../scripts/ignore-build.mjs';
import { changesNeedBump } from '../scripts/check-version';

describe('RUN_LIST.md lines', () => {
  it('one line per batch, readable by a person, and read back the same', () => {
    const entries = [
      { repo: 'gauntlet', letter: 'N', ids: ['GT-60'] },
      { repo: 'gauntlet', letter: 'P', ids: ['GT-61', 'GT-62'] },
      { repo: 'boardkit', letter: null, ids: ['BD-9'] },
    ];
    expect(entries.map(runListLine)).toEqual(['- gauntlet Batch N: GT-60', '- gauntlet Batch P: GT-61, GT-62', '- boardkit BD-9']);
    const text = runListText(entries);
    expect(text).toBe(
      '# Run list\n\nThe batches the build runner builds, top to bottom, one new Claude Code session each.\nPicked in BacklogKit ("Will be built next" → Run list). The site writes this file; the runner only reads it.\n\n- gauntlet Batch N: GT-60\n- gauntlet Batch P: GT-61, GT-62\n- boardkit BD-9\n',
    );
    expect(parseRunList(text)).toEqual({ entries, bad: [] });
    expect(runListText([])).toContain('\nNothing picked.\n');
    expect(parseRunList(runListText([])).entries).toEqual([]);
  });

  it('a line it can’t read is set aside (bad), an entry twice is kept once, Windows line endings are fine', () => {
    const r = parseRunList('# Run list\r\n\r\n- alpha Batch A: AL-1\r\n- alpha Batch A: AL-1, AL-2\r\n- alpha batch a\r\n- what is this\r\nplain text\r\n');
    expect(r.entries).toEqual([{ repo: 'alpha', letter: 'A', ids: ['AL-1'] }]);
    expect(r.bad).toEqual(['- alpha batch a', '- what is this']);
    expect(parseRunList(null)).toEqual({ entries: [], bad: [] });
    expect(runEntryKey({ repo: 'Alpha', letter: null, ids: ['AL-5'] })).toBe('alpha:item:AL-5');
  });
});

describe('run list entries (src/runList.ts)', () => {
  it('"Add every batch that can be built": the batches the page shows, top to bottom, never a stuck one', async () => {
    const data = await batchData();
    expect(pageBatches(data, DEFAULT_SORT).map((b) => `${b.repo} ${b.batch.letter ?? b.batch.items[0]!.id}`)).toEqual(['alpha A', 'alpha B', 'alpha AL-5']);
    expect(addAll(data, [], DEFAULT_SORT).map(runListLine)).toEqual(['- alpha Batch A: AL-1, AL-2', '- alpha Batch B: AL-4', '- alpha AL-5']);
    // already on the list: kept where it is, not added twice
    expect(addAll(data, [{ repo: 'alpha', letter: 'B', ids: ['AL-4'] }], DEFAULT_SORT).map(runListLine)).toEqual(['- alpha Batch B: AL-4', '- alpha Batch A: AL-1, AL-2', '- alpha AL-5']);
  });

  it('add, move, remove', () => {
    const a = { repo: 'x', letter: 'A', ids: ['X-1'] };
    const b = { repo: 'x', letter: 'B', ids: ['X-2'] };
    const c = { repo: 'y', letter: null, ids: ['Y-1'] };
    const list = addEntry(addEntry(addEntry([], a), b), c);
    expect(addEntry(list, a)).toBe(list);
    expect(moveEntry(list, runEntryKey(c), -1).map((e) => e.ids[0])).toEqual(['X-1', 'Y-1', 'X-2']);
    expect(moveEntry(list, runEntryKey(a), -1)).toBe(list);
    expect(moveEntry(list, runEntryKey(c), 1)).toBe(list);
    expect(removeEntry(list, runEntryKey(b)).map((e) => e.ids[0])).toEqual(['X-1', 'Y-1']);
  });

  it('what each entry is now: ready (with the copy text), built (version), stuck (why), gone, backlogkit (refused)', async () => {
    const files = { ...BATCH_FILES, alpha: { ...BATCH_FILES.alpha, 'BUILT.md': '# Built\n\n## 2026-12-14\n- AL-8 — Old (v1.2.0)\n- AL-9 — Older (v1.10.0)\n' }, backlogkit: { 'FEATURE_BACKLOG.md': '## Ready\n\n### BL-1 — Own\n**In short:** Own.\n**Batch:** A\n' } };
    const data = await batchData(files);
    const view = (line: string) => runEntryView(data, parseRunList(line).entries[0]!);
    const a = view('- alpha Batch A: AL-1');
    expect(a).toMatchObject({ state: 'ready', ids: ['AL-1', 'AL-2'], label: 'alpha · Batch A · AL-1, AL-2' });
    expect(a.copy).toBe('Build the backlog. BacklogKit says the top batch is Batch A: AL-1, AL-2. If you read a different top batch or different items on main, build nothing and tell me the difference.');
    expect(view('- alpha Batch B: AL-4').copy).toBe('Build Batch B. BacklogKit says Batch B is AL-4. If you read different items on main, build nothing and tell me the difference.');
    expect(view('- alpha Batch Q: AL-8, AL-9')).toMatchObject({ state: 'built', version: '1.10.0' });
    expect(view('- beta Batch A: BE-1, BE-2')).toMatchObject({ state: 'blocked', why: 'It is stuck: BE-1 waits for alpha AL-4 → run alpha Batch B first.' });
    expect(view('- gamma Batch A: GA-1')).toMatchObject({ state: 'blocked', why: 'It is stuck: GA-1 needs your answer.' });
    expect(view('- alpha Batch Z: AL-7')).toMatchObject({ state: 'gone', why: 'It is not in “Will be built next” any more.' });
    expect(view('- nowhere Batch A: NW-1')).toMatchObject({ state: 'gone' });
    expect(view('- backlogkit Batch A: BL-1')).toMatchObject({ state: 'self', why: SELF_REFUSAL });
    // saving: built entries leave the list, ready ones take the IDs they have now
    const list = parseRunList('- alpha Batch Q: AL-8, AL-9\n- alpha Batch A: AL-1\n- gamma Batch A: GA-1\n').entries;
    expect(cleanList(data, list).map(runListLine)).toEqual(['- alpha Batch A: AL-1, AL-2', '- gamma Batch A: GA-1']);
  });
});

describe('one repo at once (BL-81)', () => {
  const LIST = '- alpha Batch B: AL-4\n- gamma Batch A: GA-1\n- alpha Batch A: AL-1, AL-2\n- beta Batch A: BE-1, BE-2\n- Alpha AL-5\n';
  const wrap = (text: string) => parseRunList(text).entries.map((entry) => ({ entry }));

  it('the chips: one per repo with its count, in the list’s order (a repo’s name in capitals is the same repo)', () => {
    expect(byRepo(wrap(LIST)).map((g) => [g.repo, g.items.length])).toEqual([['alpha', 3], ['gamma', 1], ['beta', 1]]);
    expect(byRepo([])).toEqual([]);
  });

  it('taking a repo off keeps the others’ order, also after the save cleans the list', async () => {
    const list = parseRunList(LIST).entries;
    const alpha = new Set(byRepo(wrap(LIST))[0]!.items.map((x) => runEntryKey(x.entry)));
    const next = removeEntries(list, alpha);
    expect(next.map(runListLine)).toEqual(['- gamma Batch A: GA-1', '- beta Batch A: BE-1, BE-2']);
    expect(cleanList(await batchData(), next)).toEqual(next);
  });

  it('"Add all of alpha": only that repo’s left-out batches, at the bottom, none twice', async () => {
    const files = { ...BATCH_FILES, omega: { 'FEATURE_BACKLOG.md': '## Ready\n\n### OM-1 — One\n**In short:** One.\n**Batch:** A\n' } };
    const data = await batchData(files);
    const list = parseRunList('- alpha Batch B: AL-4\n').entries;
    const groups = byRepo(leftOut(data, list, DEFAULT_SORT).batches);
    expect(groups.map((g) => [g.repo, g.items.length]).sort()).toEqual([['alpha', 2], ['omega', 1]]);
    const alpha = groups.find((g) => g.repo === 'alpha')!.items.map((b) => b.entry);
    expect(addEntries(list, alpha).map(runListLine)).toEqual(['- alpha Batch B: AL-4', '- alpha Batch A: AL-1, AL-2', '- alpha AL-5']);
    expect(addEntries(addEntries(list, alpha), alpha)).toHaveLength(3);
  });

  it('the lines that can’t be built: built, gone, or stopped in the last run; a stuck one is not one of them', async () => {
    const data = await batchData({ ...BATCH_FILES, alpha: { ...BATCH_FILES.alpha, 'BUILT.md': '# Built\n\n## 2026-12-14\n- AL-9 — Older (v1.1.0)\n' } });
    const views = parseRunList('- alpha Batch Q: AL-9\n- alpha Batch Z: AL-77\n- alpha Batch A: AL-1, AL-2\n- alpha Batch B: AL-4\n- gamma Batch A: GA-1\n').entries.map((e) => runEntryView(data, e));
    expect(views.map((v) => v.state)).toEqual(['built', 'gone', 'ready', 'ready', 'blocked']);
    expect(cantBeBuilt(views, new Set()).map((v) => v.key)).toEqual(['alpha:batch:Q', 'alpha:batch:Z']);
    expect(cantBeBuilt(views, new Set(['alpha:batch:B'])).map((v) => v.key)).toEqual(['alpha:batch:Q', 'alpha:batch:Z', 'alpha:batch:B']);
  });

  it('the sentences', () => {
    expect(repoOffSentence('calendarkit', 11)).toBe('calendarkit: 11 batches taken off');
    expect(repoOffSentence('alpha', 1, 1)).toBe('alpha: 1 batch taken off. 1 stays: the runner is on it or has done it in this run');
    expect(cantOffSentence(2)).toBe("2 batches that can't be built taken off");
  });
});

describe('a commit that only changes RUN_LIST.md does not redeploy (Vercel ignored build step)', () => {
  const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' } });
  it('skips (0) only when RUN_LIST.md is all that changed since the last deploy; else builds (1)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bk-ignore-'));
    git(dir, 'init', '-q', '-b', 'main');
    writeFileSync(join(dir, 'a.txt'), '1');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-qm', 'one');
    expect(decide({}, dir)).toBe(1); // no parent: build
    const first = git(dir, 'rev-parse', 'HEAD').trim();
    writeFileSync(join(dir, 'RUN_LIST.md'), '- a Batch A: A-1\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-qm', 'list');
    expect(changedFiles('HEAD^', dir)).toEqual(['RUN_LIST.md']);
    expect(decide({}, dir)).toBe(0);
    writeFileSync(join(dir, 'a.txt'), '2');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-qm', 'code');
    writeFileSync(join(dir, 'RUN_LIST.md'), '- a Batch B: A-2\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-qm', 'list again');
    expect(decide({}, dir)).toBe(0); // vs the parent only the list changed...
    expect(decide({ VERCEL_GIT_PREVIOUS_SHA: first }, dir)).toBe(1); // ...but since the last deploy the code did too
    expect(decide({ VERCEL_GIT_PREVIOUS_SHA: 'f'.repeat(40) }, dir)).toBe(1); // unknown commit: build
    expect(onlyRunList([])).toBe(false);
    expect(changesNeedBump(['RUN_LIST.md'])).toBe(false);
  });
});

// BL-57: the sentence on top of the Run list box: what a double-click would build now.
describe('what the runner would build now (runNowSentence)', () => {
  const files = { ...BATCH_FILES, alpha: { ...BATCH_FILES.alpha, 'BUILT.md': '# Built\n\n## 2026-12-14\n- AL-9 — Older (v1.4.0)\n' }, backlogkit: { 'FEATURE_BACKLOG.md': '## Ready\n\n### BL-1 — Own\n**In short:** Own.\n**Batch:** A\n' } };
  const sentence = async (text: string) => {
    const data = await batchData(files);
    return runNowSentence(parseRunList(text).entries.map((e) => runEntryView(data, e)));
  };

  it('empty list: builds nothing, and says the list is empty', async () => {
    expect(await sentence('')).toBe('If you start the runner now it builds nothing: the run list is empty.');
    expect(RUN_NOW_EMPTY).toBe('If you start the runner now it builds nothing: the run list is empty.');
  });

  it('all build: the count and the first one, no "skipped"', async () => {
    expect(await sentence('- alpha Batch B: AL-4\n- alpha Batch A: AL-1\n- alpha AL-5\n')).toBe('If you start the runner now it builds 3 batches, starting with alpha Batch B.');
    expect(await sentence('- alpha AL-5\n')).toBe('If you start the runner now it builds 1 batch, starting with alpha AL-5.');
  });

  it('a mix: built, blocked, gone and backlogkit’s own are counted as skipped; it starts with the first one that builds', async () => {
    const text = '- alpha Batch Q: AL-9\n- gamma Batch A: GA-1\n- backlogkit Batch A: BL-1\n- alpha Batch Z: AL-7\n- alpha Batch A: AL-1\n- beta Batch A: BE-1, BE-2\n- alpha Batch B: AL-4\n';
    expect(await sentence(text)).toBe('If you start the runner now it builds 2 batches, starting with alpha Batch A. 5 will be skipped.');
  });

  it('nothing on the list builds: builds nothing, and says why in one line', async () => {
    expect(await sentence('- alpha Batch Q: AL-9\n- gamma Batch A: GA-1\n- backlogkit Batch A: BL-1\n')).toBe(RUN_NOW_NONE);
    expect(RUN_NOW_NONE).toBe("If you start the runner now it builds nothing: every batch on the list is built or can't be built now.");
  });
});
