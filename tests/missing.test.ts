// BL-40: an item number that is in none of a repo's lists is a problem ("bettracker BT-52 is in no list.").
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { allListProblems, declaredPrefix, highestNumber, listProblems } from '../lib/list-health.mjs';
import { parseBacklog, parseBuiltDays, parseDropped, parseIdeas, parseInternalIds } from '../lib/lists.mjs';
// @ts-expect-error plain .mjs script without types
import { checkLists } from '../scripts/check-lists.mjs';

const HEAD = '# Backlog\n\nItem IDs are BT-1, BT-2, ...\n';
const BUILT_1_2 = '## 2026-12-01\n- BT-2 — Two (v1.1.0)\n- BT-1 — One (v1.0.0)\n';
const check = (backlog: string, built: string, ideas = '') =>
  listProblems({
    repo: 'bettracker',
    prefix: 'BT',
    planned: parseBacklog(backlog),
    built: parseBuiltDays(built),
    ideas: parseIdeas(ideas),
    highest: highestNumber(declaredPrefix(backlog), backlog, built, ideas),
    dropped: parseDropped(backlog),
  });

describe('an item in no list (BL-40)', () => {
  it('a gap in the middle: one problem per number, with the sentence to paste', () => {
    const ps = check(`${HEAD}\n## Ready\n\n### BT-5 — Five\n**In short:** Five.\n\n## Held\n\n### BT-6 — Six\nHeld.\n`, BUILT_1_2);
    expect(ps.map((p) => p.text)).toEqual(['bettracker BT-3 is in no list.', 'bettracker BT-4 is in no list.']);
    expect(ps[0]!.kind).toBe('missing');
    expect(ps[0]!.copy).toBe(
      'In bettracker: BT-3 is not in FEATURE_BACKLOG.md or BUILT.md. Find it in git history (`git log -S"BT-3" -- FEATURE_BACKLOG.md BUILT.md`). If it shipped, add its line to BUILT.md; if it was never built, put its spec back in FEATURE_BACKLOG.md; if I dropped it on purpose, add it to the Dropped line. Then push.',
    );
  });

  it('the newest item vanished: still caught when another item, a Blocked line or an idea names it', () => {
    const backlog = `${HEAD}\n## Ready\n\n### BT-3 — Three\n**In short:** Three.\nBlocked: waits for bettracker BT-4\n`;
    expect(check(backlog, BUILT_1_2).map((p) => p.id)).toEqual(['BT-4']);
    expect(check(`${HEAD}\n## Ready\n`, BUILT_1_2, '- I-1 — More of it\n  From BT-3\n').map((p) => p.id)).toEqual(['BT-3']);
  });

  it('an ID on the Dropped line is accounted for, and is not a planned item', () => {
    const backlog = `${HEAD}Dropped: BT-3 (not worth it), BT-4 (done another way, see BT-2)\n\n## Ready\n\n### BT-5 — Five\n**In short:** Five.\n`;
    expect(parseDropped(backlog)).toEqual(['BT-3', 'BT-4']);
    expect(check(backlog, BUILT_1_2)).toEqual([]);
    expect(parseBacklog(backlog).flatMap((s) => s.items.map((i) => i.id))).toEqual(['BT-5']);
    expect(parseDropped('## Ready\n\nDropped: BT-9\n')).toEqual([]); // only in the header counts
    expect(parseDropped(null)).toEqual([]);
  });

  it('a repo that declares no ID letters is not checked; idea numbers (I-n) are ignored', () => {
    const backlog = '## Ready\n\n### BT-5 — Five\n**In short:** Five.\n';
    expect(highestNumber(declaredPrefix(backlog), backlog, BUILT_1_2)).toBe(0);
    expect(check(backlog, BUILT_1_2)).toEqual([]);
    expect(check(`${HEAD}\n## Ready\n`, BUILT_1_2, '- I-1 — a\n- I-9 — b\n')).toEqual([]);
    expect(highestNumber('BT', 'ABT-7 and BT-12a, BT-3', null)).toBe(12);
  });

  it('the "Item IDs are BT-1, BT-2, ..." line names no items: a new repo has nothing missing', () => {
    expect(highestNumber('BT', `${HEAD}\n## Ready\n`)).toBe(0);
    expect(check(`${HEAD}\n## Ready\n`, '')).toEqual([]);
  });

  it('a built line under "### Internal" is in the built list; statmuse\'s longer Dropped wording is read', () => {
    const built = '## 2026-12-02\n- BT-4 — Four (v1.2.0)\n\n### Internal\n- BT-3 — No bug, a test pins it\n- A note with no ID\n\n' + BUILT_1_2;
    expect(parseInternalIds(built)).toEqual(['BT-3']);
    expect(listProblems({ repo: 'bettracker', prefix: 'BT', built: parseBuiltDays(built), highest: 4 }).map((p) => p.id)).toEqual(['BT-3']);
    expect(listProblems({ repo: 'bettracker', prefix: 'BT', built: parseBuiltDays(built), highest: 4, dropped: parseInternalIds(built) })).toEqual([]);
    expect(parseDropped('Dropped, never built, IDs not to be reused: SM-9 (2026-12-07, fine as it is).\n\n## Ready\n')).toEqual(['SM-9']);
  });

  it('a lettered ID (BT-3a) accounts for its number', () => {
    expect(check(`${HEAD}\n## Ready\n\n### BT-3a — Three, part one\n**In short:** Three.\n`, BUILT_1_2)).toEqual([]);
  });

  it('allListProblems passes each project\'s highest number and dropped IDs', () => {
    const p = { repo: 'bettracker', error: null, prefix: 'BT', planned: [], built: parseBuiltDays(BUILT_1_2), ideas: [] };
    expect(allListProblems({ projects: [{ ...p, highest: 3, dropped: [] }] }).map((x) => x.text)).toEqual(['bettracker BT-3 is in no list.']);
    expect(allListProblems({ projects: [{ ...p, highest: 3, dropped: ['BT-3'] }] })).toEqual([]);
    expect(allListProblems({ projects: [p] })).toEqual([]);
  });
});

describe('check-lists has the rule too (BL-40)', () => {
  let dir = '';
  afterEach(() => dir && rmSync(dir, { recursive: true, force: true }));
  const repo = (head: string) => {
    dir = mkdtempSync(join(tmpdir(), 'bk-missing-'));
    writeFileSync(join(dir, 'FEATURE_BACKLOG.md'), `Item IDs are GT-1.\n${head}\n## Ready\n\n### GT-4 — Four\n**In short:** Four.\n`);
    writeFileSync(join(dir, 'BUILT.md'), '## 2026-12-01\n- GT-2 — x (v1.2.0)\n- GT-1 — y (v1.1.0)\n');
    writeFileSync(join(dir, 'package.json'), '{"version":"1.2.0"}');
    return dir;
  };

  it('a number in no list fails the check; the Dropped line clears it', () => {
    const errors: string[] = checkLists(repo(''));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^this repo GT-3 is in no list\. Fix: GT-3 is not in FEATURE_BACKLOG\.md or BUILT\.md\./);
    rmSync(dir, { recursive: true, force: true });
    expect(checkLists(repo('Dropped: GT-3 (no longer wanted)\n'))).toEqual([]);
  });
});
