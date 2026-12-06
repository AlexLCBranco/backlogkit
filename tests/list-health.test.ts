// BL-37: the shared list rules (lib/list-health.mjs), used by check-lists, the site's health line and BL-38.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { allListProblems, declaredPrefix, listProblems } from '../lib/list-health.mjs';
import { parseBacklog, parseBuiltDays, parseIdeas } from '../lib/lists.mjs';
import { cutPlanned } from '../lib/moves.mjs';
// @ts-expect-error plain .mjs script without types
import { checkLists } from '../scripts/check-lists.mjs';

const BACKLOG = [
  '# Backlog', '', 'Item IDs are GT-1.', '', '## Ready', '',
  '### GT-14 — Shipped but still planned', '**In short:** Something.', '',
  '### GT-15 — No summary', 'Just text.', '',
  '### XX-3 — Wrong letters', '**In short:** Odd one.', '',
  '### GT-16 — Twice', '**In short:** One.', '',
  '### GT-16 — Twice', '**In short:** Two.', '',
  '## Held', '', '### GT-20 — Held, no summary is fine', 'Text.', '',
].join('\n');
const BUILT = '# Built\n\n## 2026-12-01\n- GT-14 — Shipped but still planned (v1.2.0)\n- A fix with no ID (v1.1.1)\n';
const IDEAS = '# Ideas\n\n- I-1 — Good one [why: later]\n- I-2 — Odd reason [why: someday]\n';
const GOOD = { planned: parseBacklog('Item IDs are GT-1.\n\n## Ready\n\n### GT-1 — Fine\n**In short:** Fine.\n'), built: parseBuiltDays(BUILT.replace(/GT-14/g, 'GT-2')), ideas: parseIdeas('- I-1 — Fine [why: later]\n') };

describe('listProblems (BL-37)', () => {
  it('finds each problem once, in plain words with real names, each with a fix to copy', () => {
    const ps = listProblems({ repo: 'gauntlet', prefix: 'GT', planned: parseBacklog(BACKLOG), built: parseBuiltDays(BUILT), ideas: parseIdeas(IDEAS) });
    expect(ps.map((p) => p.text)).toEqual([
      'gauntlet GT-14 is in the plan and in the built list.',
      'gauntlet GT-16 is in the plan twice.',
      "gauntlet XX-3 in the plan does not start with GT-, the letters this project's IDs use.",
      'gauntlet GT-15 has no one-line summary (the “In short” line).',
      'gauntlet I-2 has a reason the site doesn\'t know ("someday").',
    ]);
    expect(ps.map((p) => p.kind)).toEqual(['both', 'twice', 'prefix', 'short', 'reason']);
    for (const p of ps) expect(p.copy).toMatch(/^In gauntlet: .+ push\.$/);
    expect(ps[0]!.copy).toBe('In gauntlet: GT-14 is in FEATURE_BACKLOG.md and in BUILT.md. It has shipped, so cut it from FEATURE_BACKLOG.md and push.');
    expect(ps[4]!.idea?.id).toBe('I-2');
  });

  it('good lists have no problems; no prefix known skips the letters check', () => {
    expect(listProblems({ repo: 'gauntlet', prefix: 'GT', ...GOOD })).toEqual([]);
    expect(listProblems({ repo: 'x', prefix: null, planned: parseBacklog('## Ready\n\n### AB-1 — x\n**In short:** y.\n') })).toEqual([]);
  });

  it('unassigned ideas: twice and unknown reasons, named "Unassigned ideas"', () => {
    const ps = listProblems({ unassigned: parseIdeas('- U-1 — a [why: nope]\n- U-1 — b\n') });
    expect(ps.map((p) => p.text)).toEqual(['Unassigned ideas U-1 is in the unassigned ideas twice.', 'Unassigned ideas U-1 has a reason the site doesn\'t know ("nope").']);
    expect(ps[0]!.copy).toMatch(/^In backlogkit: U-1 appears twice in UNASSIGNED_IDEAS.md/);
  });

  it('allListProblems: every read repo plus the unassigned ideas; unread repos are left out', () => {
    const project = (repo: string, extra = {}) => ({ repo, error: null, prefix: 'GT', planned: parseBacklog(BACKLOG), built: parseBuiltDays(BUILT), ideas: [], ...extra });
    const ps = allListProblems({ projects: [project('a'), project('b', { error: 'Not read' })], unassigned: { ideas: parseIdeas('- U-1 — a [why: nope]\n') } });
    expect(new Set(ps.map((p) => p.repo))).toEqual(new Set(['a', null]));
  });

  it('declaredPrefix reads the "Item IDs are XX-1" line', () => {
    expect(declaredPrefix(BACKLOG)).toBe('GT');
    expect(declaredPrefix('## Ready\n')).toBe(null);
  });
});

describe('check-lists uses the same rules', () => {
  let dir = '';
  afterEach(() => dir && rmSync(dir, { recursive: true, force: true }));
  const repo = (files: Record<string, string>) => {
    dir = mkdtempSync(join(tmpdir(), 'bk-lists-'));
    for (const [f, t] of Object.entries(files)) writeFileSync(join(dir, f), t);
    return dir;
  };

  it('reports the shared problems, plus the prefix line and the version entry', () => {
    const errors: string[] = checkLists(repo({ 'FEATURE_BACKLOG.md': BACKLOG, 'BUILT.md': BUILT, 'IDEAS.md': IDEAS, 'package.json': '{"version":"1.3.0"}' }));
    expect(errors).toContain('this repo GT-14 is in the plan and in the built list. Fix: GT-14 is in FEATURE_BACKLOG.md and in BUILT.md. It has shipped, so cut it from FEATURE_BACKLOG.md and push.');
    expect(errors.some((e) => e.startsWith('this repo GT-15 has no one-line summary'))).toBe(true);
    expect(errors.some((e) => e.startsWith('this repo I-2 has a reason'))).toBe(true);
    expect(errors.at(-1)).toMatch(/package.json is 1.3.0 but BUILT.md has no entry/);
    expect(checkLists(repo({ 'FEATURE_BACKLOG.md': '## Ready\n' }))).toEqual(['FEATURE_BACKLOG.md has no "Item IDs are XX-1" line naming this repo\'s prefix']);
  });

  it('good lists pass', () => {
    expect(checkLists(repo({ 'FEATURE_BACKLOG.md': 'Item IDs are GT-1.\n\n## Ready\n\n### GT-1 — Fine\n**In short:** Fine.\n', 'BUILT.md': '## 2026-12-01\n- GT-2 — x (v1.2.0)\n', 'package.json': '{"version":"1.2.0"}' }))).toEqual([]);
  });
});

describe('cutPlanned (BL-37)', () => {
  it('cuts every block of a built ID, keeps the rest and the line endings', () => {
    const out = cutPlanned({ backlog: BACKLOG.replace(/\n/g, '\r\n'), built: BUILT, id: 'GT-14' });
    expect(out.title).toBe('Shipped but still planned');
    expect(out.backlog).not.toContain('GT-14');
    expect(out.backlog).toContain('### GT-15 — No summary\r\n');
    expect(cutPlanned({ backlog: BACKLOG, built: BUILT + '- GT-16 — Twice (v1.3.0)\n', id: 'GT-16' }).backlog).not.toContain('GT-16');
  });
  it('refuses an ID that is not built, or not planned', () => {
    expect(() => cutPlanned({ backlog: BACKLOG, built: BUILT, id: 'GT-15' })).toThrow('GT-15 is not in BUILT.md, so it stays in the plan.');
    expect(() => cutPlanned({ backlog: '## Ready\n', built: BUILT, id: 'GT-14' })).toThrow('GT-14 is not in the plan any more. Reload the page.');
  });
});
