// BL-68: what the hover box says about each ID of a line (src/itemInfo.ts).
import { describe, expect, it } from 'vitest';
import { itemInfos } from '../src/itemInfo';
import { batchData } from './batch-fixtures';

const FILES = {
  alpha: {
    'FEATURE_BACKLOG.md': '## Ready\n\n### AL-2 — Second\n**In short:** Two in plain words.\n**Batch:** A\n\n### AL-1 — First\n**Batch:** A\nNo summary here.\n',
    'BUILT.md': '# Built — alpha\n\n## 2026-12-01\n- AL-3 — Done thing (v1.0.0) (took 5 min, suite 1 min)\n  What you see.\n',
  },
};

describe('itemInfos (BL-68)', () => {
  it('title and In short from the plan, a dash for none, built already with its title, unknown IDs said plainly', async () => {
    const data = await batchData(FILES);
    expect(itemInfos(data, 'Alpha', ['AL-9', 'AL-1', 'AL-2', 'AL-3', 'AL-1'])).toEqual([
      { id: 'AL-3', head: 'AL-3 — built already', text: 'Done thing', state: 'built' },
      { id: 'AL-2', head: 'AL-2 — Second', text: 'Two in plain words.', state: 'planned' },
      { id: 'AL-1', head: 'AL-1 — First', text: '—', state: 'planned' },
      { id: 'AL-9', head: 'AL-9 — not in the plan any more', text: null, state: 'gone' },
    ]);
  });
  it('a project whose lists were not read: says so, never "not in the plan"', async () => {
    const data = await batchData(FILES);
    expect(itemInfos(data, 'nowhere', ['NO-1'])[0]!.head).toBe("NO-1 — can't read nowhere's lists right now");
  });
});
