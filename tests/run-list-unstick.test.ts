// BL-61: under the Run list, what is ready but left out of it, and which stuck items it will free.
import { describe, expect, it } from 'vitest';
import { parseRunList, runEntryKey, runListLine } from '../lib/run-list.mjs';
import { insertAfter, leftOut, placeAfter, runEntryView, runNowSentence, willUnstick } from '../src/runList';
import { DEFAULT_SORT } from '../src/sort';
import { BATCH_FILES, batchData } from './batch-fixtures';

const list = (text: string) => parseRunList(text).entries;
const item = (id: string, ...lines: string[]) => `### ${id} — Title ${id}\n**In short:** ${id} in plain words.\n${lines.join('\n')}\n`;
const FILES = {
  ...BATCH_FILES,
  // EP-1 waits for two things; EP-2 waits for one built thing and one planned one.
  epsilon: { 'FEATURE_BACKLOG.md': ['## Ready\n', item('EP-1', '**Batch:** A', 'Blocked: waits for alpha AL-1, alpha AL-5'), item('EP-2', '**Batch:** B', 'Blocked: waits for delta DE-1, alpha AL-2')].join('\n') },
  backlogkit: { 'FEATURE_BACKLOG.md': ['## Ready\n', item('BL-1', '**Batch:** A', 'Text.')].join('\n') },
};

describe('BL-61 "Ready, not in the list"', () => {
  it('a ready batch not in the list is listed, in the list’s wording; one in the list is not; a fully stuck batch is not', async () => {
    const data = await batchData(FILES);
    const out = leftOut(data, list('- alpha Batch A: AL-1, AL-2\n'), DEFAULT_SORT);
    expect(out.batches.map((b) => b.label)).toEqual(['alpha · Batch B · AL-4', 'alpha · AL-5']);
    expect(out.batches.map((b) => runListLine(b.entry))).toEqual(['- alpha Batch B: AL-4', '- alpha AL-5']);
    // beta A and epsilon A/B are all stuck; backlogkit's own batch is counted apart (the runner never builds it)
    expect(out.self).toBe(1);
    const all = leftOut(data, list('- alpha Batch A: AL-1, AL-2\n- alpha Batch B: AL-4\n- alpha AL-5\n'), DEFAULT_SORT);
    expect(all.batches).toEqual([]);
  });
});

describe('BL-61 "Will come unstuck"', () => {
  it('an item waiting for an ID a line builds is listed with that line; one waiting for something else is counted in "more"; a "?" item never counts', async () => {
    const data = await batchData(FILES);
    const r = willUnstick(data, list('- alpha Batch A: AL-1, AL-2\n'), DEFAULT_SORT);
    // BE-2 waits for AL-1 (line 1). EP-2 waits for DE-1 (built) and AL-2 (line 1). BE-1 waits for AL-4 (not on the
    // list) and EP-1 for AL-5 (not on the list): "more". AL-3 and GA-1 ask the owner: neither.
    expect(r.items.map((u) => u.text)).toEqual(['beta BE-2 · waits for AL-1 · built by line 1 of this list', 'epsilon EP-2 · waits for AL-2 · built by line 1 of this list']);
    expect(r.more).toBe(2);
    // its own batch is not on the list: a warning, and Add puts it right below line 1
    const be2 = r.items[0]!;
    expect(be2).toMatchObject({ warn: 'missing', ownName: 'beta Batch A', ownLine: null, line: 1 });
    expect(runListLine(be2.ownEntry)).toBe('- beta Batch A: BE-1, BE-2');
    const added = insertAfter(list('- alpha Batch A: AL-1, AL-2\n- alpha AL-5\n'), be2.ownEntry, be2.unlockerKey);
    expect(added.map(runListLine)).toEqual(['- alpha Batch A: AL-1, AL-2', '- beta Batch A: BE-1, BE-2', '- alpha AL-5']);
  });

  it('waiting for two IDs: both on the list → listed with the later line; one outside the list → not listed, counted', async () => {
    const data = await batchData(FILES);
    const both = willUnstick(data, list('- alpha AL-5\n- alpha Batch A: AL-1, AL-2\n'), DEFAULT_SORT);
    expect(both.items.find((u) => u.id === 'EP-1')?.text).toBe('epsilon EP-1 · waits for AL-1, AL-5 · built by line 2 of this list');
    const one = willUnstick(data, list('- alpha Batch A: AL-1, AL-2\n'), DEFAULT_SORT);
    expect(one.items.find((u) => u.id === 'EP-1')).toBeUndefined();
  });

  it('built before the thing it waits for: a warning, and its fix moves it right below that line', async () => {
    const data = await batchData(FILES);
    const l = list('- beta Batch A: BE-1, BE-2\n- alpha Batch A: AL-1, AL-2\n- alpha Batch B: AL-4\n');
    const r = willUnstick(data, l, DEFAULT_SORT);
    const be1 = r.items.find((u) => u.id === 'BE-1')!;
    expect(be1).toMatchObject({ warn: 'before', ownLine: 1, line: 3, ownName: 'beta Batch A' });
    const fixed = placeAfter(l, be1.ownKey, be1.unlockerKey);
    expect(fixed.map(runListLine)).toEqual(['- alpha Batch A: AL-1, AL-2', '- alpha Batch B: AL-4', '- beta Batch A: BE-1, BE-2']);
    // after the fix nothing warns
    expect(willUnstick(data, fixed, DEFAULT_SORT).items.filter((u) => u.id.startsWith('BE')).map((u) => u.warn)).toEqual([null, null]);
  });

  it('a stuck line freed by a line above it counts as built in the "If you start the runner now" sentence', async () => {
    const data = await batchData(FILES);
    const l = list('- alpha Batch A: AL-1, AL-2\n- beta Batch A: BE-1, BE-2\n');
    const views = l.map((e) => runEntryView(data, e));
    expect(runNowSentence(views)).toBe('If you start the runner now it builds 1 batch, starting with alpha Batch A. 1 will be skipped.');
    const freed = new Set(willUnstick(data, l, DEFAULT_SORT).items.filter((u) => !u.warn).map((u) => u.ownKey));
    expect(freed).toEqual(new Set([runEntryKey(l[1]!)]));
    expect(runNowSentence(views, freed)).toBe('If you start the runner now it builds 2 batches, starting with alpha Batch A.');
  });
});
