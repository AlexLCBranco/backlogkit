// BL-82: the "Public vs private" page's words and counting. Pure functions; the page is src/BothSitesPage.tsx.
import { parseSitesLine } from '../lib/sites.mjs';
import type { SiteVersions } from '../lib/versions.mjs';
import type { Data, PlannedItem, Project, Sites } from './types';

export const EMPTY_BOTH = 'No project has two sites yet.';
export const NO_SITES_FILE = 'This project has two sites, but the list of what is different between them is not written yet (its SITES.md file).';
export const NOT_WRITTEN = 'This list is not written yet.';
export const NOTHING = 'Nothing.';

/** The projects with two sites: the ones with a SITES.md, and the ones projects.json says have two ("twoSites"). */
export const twoSiteProjects = (data: Data): Project[] => data.projects.filter((p) => p.sites || p.twoSites);

const nums = (v: string) => v.split('.').map(Number);
/** < 0 when a is older than b, 0 when they are the same version. */
export function compareVersions(a: string, b: string): number {
  const [x, y] = [nums(a), nums(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! - y[i]!;
  return 0;
}

/** How many versions BUILT.md names after `older`, up to and including `newer`. */
export function versionsBetween(built: Project['built'], older: string, newer: string): number {
  const all = new Set(built.flatMap((d) => d.items.map((i) => i.version)).filter((v): v is string => !!v));
  return [...all].filter((v) => compareVersions(v, older) > 0 && compareVersions(v, newer) <= 0).length;
}

export interface Gap { kind: 'same' | 'behind' | 'ahead' | 'unread'; text: string }

/** The sentences after the two versions. `v` undefined = still being read. A site that is not live has nothing to compare. */
export function siteGap(sites: Pick<Sites, 'private' | 'public'>, v: SiteVersions | undefined, built: Project['built']): Gap[] {
  if (!v) return [];
  const unread = (['private', 'public'] as const).filter((k) => sites[k] && !v[k]);
  if (unread.length) return unread.map((k) => ({ kind: 'unread', text: `could not read the ${k} site's version` }));
  if (!sites.private || !sites.public) return [];
  const d = compareVersions(v.public!, v.private!);
  if (d === 0) return [{ kind: 'same', text: 'same version' }];
  if (d > 0) return [{ kind: 'ahead', text: 'public is newer than private' }];
  const n = versionsBetween(built, v.public!, v.private!);
  if (!n) return [{ kind: 'behind', text: 'public is behind (its built list does not say by how many versions)' }];
  return [{ kind: 'behind', text: `public is ${n} ${n === 1 ? 'version' : 'versions'} behind` }];
}

export interface Coming { item: PlannedItem; only: 'private' | 'public'; held: boolean }

/** Planned items whose spec says "**Sites:** private only" or "public only", in plan order. */
export function comingItems(p: Project): Coming[] {
  return p.planned
    .filter((s) => s.kind !== 'other')
    .flatMap((s) =>
      s.items.flatMap((item) => {
        const only = item.table ? null : parseSitesLine(item.body);
        return only === 'private' || only === 'public' ? [{ item, only, held: s.kind === 'held' }] : [];
      }),
    );
}
