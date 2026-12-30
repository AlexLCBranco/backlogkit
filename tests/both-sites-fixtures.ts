// BL-82: calendarkit's two sites, for the unit and browser tests. The built list is a saved copy (2026-12-26); the SITES.md
// is written for the tests (calendarkit has none yet: CK-188).
import { readFileSync } from 'node:fs';
import { loadAll } from '../lib/github.mjs';
import type { Data } from '../src/types';
import { mockGithub, projectsJson } from './fixtures';

export const CK_BUILT = readFileSync('tests/calendarkit-built-2026-12-26.md', 'utf8');
export const PRIVATE_URL = 'https://ck.example.com/calendar';
export const PUBLIC_URL = 'https://hoops.example.com';
export const TWO_LISTS = `Private: ${PRIVATE_URL}\nPublic: ${PUBLIC_URL}\n\n## Only on the private site\n- The Slate\n- The travel map\n\n## Only on the public site\n- nothing\n`;
export const THREE_LISTS = `${TWO_LISTS}\n## Different on each site\n- The team calendar: small squares on the public one\n`;
/** BL-88: ids on some lines, a line on one site only, two sites that say their own words, and one that says it no known way. */
export const CK_SITES = `Private: ${PRIVATE_URL}
Public: ${PUBLIC_URL}

## Only on the private site
- The Slate's odds [id: slate-odds]
- The travel map
- The Cup's "History" tab [id: cup-history]
- Live scores while games are on, and the final score as soon as a game ends (the public site gets its scores once a day) [id: slate-live]

## Only on the public site
- "Add to my calendar" in a game's menu: Google Calendar, or a file for any other calendar [id: schedule-export]

## Different on each site
- The name: CalendarKit on the private site, Hoops Calendar on the public one [id: site-name]
- The team calendar: small squares on the public one
`;
export const CK_BACKLOG = `Item IDs are CK-1 and up.

## Ready

### CK-190 — Only mine
**In short:** You get a new button.
**Sites:** private only

### CK-191 — Both of them
**In short:** Both get it.
**Sites:** both

## Held

### CK-192 — Only theirs
**In short:** Strangers get a welcome.
**Sites:** public only
`;
export const CK_IDEAS = '# Ideas — calendarkit\n\n- I-1 — Old idea (2026-11-01)\n';

export async function bothData(ideas = CK_IDEAS): Promise<Data> {
  const repos = ['calendarkit', 'rotationkit', 'listless', 'broken', 'single', 'tomb'];
  const { fetchImpl } = mockGithub({
    repos: repos.map((name) => ({ name })),
    files: {
      calendarkit: { 'FEATURE_BACKLOG.md': CK_BACKLOG, 'BUILT.md': CK_BUILT, 'IDEAS.md': ideas, 'SITES.md': CK_SITES },
      rotationkit: { 'BUILT.md': '# Built\n', 'SITES.md': TWO_LISTS.replace(PUBLIC_URL, 'not live yet').replace(PRIVATE_URL, 'https://rot.example.com') },
      listless: { 'IDEAS.md': '# Ideas\n' },
      broken: { 'IDEAS.md': '# Ideas\n', 'SITES.md': 'Private: https://b.app\nPublic: later\n' },
      single: { 'IDEAS.md': '# Ideas\n' },
      tomb: { 'IDEAS.md': '# Ideas\n', 'SITES.md': THREE_LISTS },
    },
    projectsJson: projectsJson(repos.map((repo) => ({ repo, status: repo === 'tomb' ? 'dead' : 'active', url: repo === 'listless' ? 'https://listless.example.com' : null, ...(repo === 'listless' ? { twoSites: true } : {}) }))),
  });
  return (await loadAll({ token: 'tok', fetchImpl })) as Data;
}
