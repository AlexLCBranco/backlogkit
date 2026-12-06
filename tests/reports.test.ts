// BL-30: REPORTS.md parsed, and "Last sessions" picked from it.
import { describe, expect, it } from 'vitest';
import { parseReports } from '../lib/lists.mjs';
import { lastSessions, shortHeading } from '../src/batches';
import { batchData, BATCH_FILES } from './batch-fixtures';

const REPORTS = [
  '# Reports — footykit',
  '',
  'Claude Code\'s end-of-run reports, newest first.',
  '',
  '## 2026-12-05 — Batch A: FK-80, FK-85',
  '',
  '**Built**',
  '- FK-80 — Score chips (v0.90.0). The slate shows score chips',
  '  on every card.',
  '**Blocked:** FK-85 waits for an answer.',
  '',
  '## 2026-12-04 — FK-78, FK-79 (run stopped by the owner after FK-79)',
  '',
  '**Built:** v0.88.0 and v0.89.0.',
  '- FK-78 (v0.88.0): the popup.',
  '',
  '## Not a report',
  'Text under a heading with no date.',
  '',
].join('\n');

describe('parseReports (BL-30)', () => {
  it('reads both heading styles: date, batch letter if named, the IDs, the text and its first line', () => {
    const r = parseReports(REPORTS);
    expect(r).toHaveLength(2);
    expect(r[0]).toEqual({
      date: '2026-12-05',
      heading: 'Batch A: FK-80, FK-85',
      batch: 'A',
      ids: ['FK-80', 'FK-85'],
      first: 'Built: FK-80 — Score chips (v0.90.0). The slate shows score chips on every card.',
      text: '**Built**\n- FK-80 — Score chips (v0.90.0). The slate shows score chips\n  on every card.\n**Blocked:** FK-85 waits for an answer.',
    });
    expect(r[1]).toMatchObject({ date: '2026-12-04', heading: 'FK-78, FK-79 (run stopped by the owner after FK-79)', batch: null, ids: ['FK-78', 'FK-79'], first: 'Built: v0.88.0 and v0.89.0.' });
  });
  it('a file with no dated headings, or no file, gives none', () => {
    expect(parseReports('# Reports\n\nNothing yet.\n')).toEqual([]);
    expect(parseReports(null)).toEqual([]);
  });
  it('CRLF reads the same', () => {
    expect(parseReports(REPORTS.replace(/\n/g, '\r\n'))).toEqual(parseReports(REPORTS));
  });
});

describe('shortHeading (BL-35): a heading with no batch or IDs, at most 60 characters, cut at a word', () => {
  it('a short heading stays as it is (spaces tidied)', () => {
    expect(shortHeading('Cleanup of the tests')).toBe('Cleanup of the tests');
    expect(shortHeading('  Two   spaces ')).toBe('Two spaces');
    expect(shortHeading('x'.repeat(60))).toBe('x'.repeat(60));
  });
  it('a long one is cut at the last whole word, never mid-word, and is at most 60 characters with its "…"', () => {
    const long = 'Moved the tests around and fixed the flaky marquee check in the end-to-end suite today';
    const out = shortHeading(long);
    expect(out).toBe('Moved the tests around and fixed the flaky marquee check in…');
    expect(out.length).toBeLessThanOrEqual(60);
    expect(long.startsWith(out.slice(0, -1))).toBe(true);
    expect(long[out.length - 1]).toBe(' '); // the cut is at a space
  });
  it('no dangling punctuation before the "…"; one huge word is cut hard', () => {
    expect(shortHeading('Housekeeping, ' + 'tidy '.repeat(9) + 'and the rest of it, more and more')).not.toMatch(/[,\s]…$/);
    expect(shortHeading('y'.repeat(80))).toBe('y'.repeat(59) + '…');
  });
});

describe('lastSessions (BL-30)', () => {
  const now = new Date(2026, 11, 5, 12);
  const files = {
    ...BATCH_FILES,
    alpha: {
      ...BATCH_FILES.alpha,
      'BUILT.md': '# Built — alpha\n\n## 2026-12-05\n- AL-9 — Shipped one (v1.0.0)\n',
      'REPORTS.md': '# Reports\n\n## 2026-12-05 — Batch A: AL-9, AL-1\n\nBuilt AL-9. AL-1 left over.\n\n## 2026-12-01 — AL-8\n\nOld.\n',
    },
    beta: { ...BATCH_FILES.beta, 'REPORTS.md': '# Reports\n\n## 2026-11-28 — BE-0\n\nToo old to show.\n' },
    gamma: { ...BATCH_FILES.gamma, 'REPORTS.md': '# Reports\n\n## 2026-12-03 — GA-0\n\nFine.\n' },
  };
  it('the newest report of each project from the last 7 days, newest first; built IDs link, planned ones are still to build', async () => {
    const data = await batchData(files);
    const list = lastSessions(data, 'name-asc', [], now);
    expect(list.map((r) => `${r.repo} ${r.date}`)).toEqual(['alpha 2026-12-05', 'gamma 2026-12-03']);
    expect(list[0]).toMatchObject({ batch: 'A', ids: [{ id: 'AL-9', built: true }, { id: 'AL-1', built: false }], still: ['AL-1'], first: 'Built AL-9. AL-1 left over.' });
    expect(list[1]!.still).toEqual([]);
    expect(lastSessions(data, 'name-asc', ['gamma'], now).map((r) => r.repo)).toEqual(['gamma']);
  });
  it('a project without REPORTS.md has none and no problem is reported', async () => {
    const data = await batchData(BATCH_FILES);
    expect(data.projects.every((p) => Array.isArray(p.reports) && !p.reports.length)).toBe(true);
    expect(data.problems).toEqual([]);
    expect(lastSessions(data, 'name-asc', [], now)).toEqual([]);
  });
});
