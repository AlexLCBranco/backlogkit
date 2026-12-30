// BL-82, BL-88: the "Public vs private" page's words and counting. Pure functions; the page is src/BothSitesPage.tsx.
import { parseSitesLine } from '../lib/sites.mjs';
import type { SiteVersions } from '../lib/versions.mjs';
import { siteChangeStart } from '../lib/moves.mjs';
import type { SiteFilter } from './siteFilter';
import type { Data, Idea, PlannedItem, Project, Sites } from './types';

export const EMPTY_BOTH = 'No project has two sites yet.';
export const NO_SITES_FILE = 'This project has two sites, but the list of what is different between them is not written yet (its SITES.md file).';
export const NOT_WRITTEN = 'What both sites have, but not the same, is not written down yet.';
export const NOTHING = 'Nothing here.';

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

// ---------- BL-88: one table per project ----------

export const OTHER = 'Other';
/** The page's names for the lists of SITES.md, and for the plan's rows. api/move.ts takes only these. */
export const LIST = { private: 'Only on the private site', public: 'Only on the public site', different: 'Different on each site', planned: 'Planned for one site only' } as const;
export const NOT_SAME = 'not the same';

/** true = it has it, false = it does not; words = how it is on that site. */
export type Cell = boolean | string;
export interface SiteRow {
  kind: 'private' | 'public' | 'different';
  /** Which list the owner's wish names, and the line of it, word for word. */
  list: string;
  line: string;
  /** What the first column says: the line, or the part of it before each site's own words. */
  feature: string;
  private: Cell;
  public: Cell;
  group: string;
  planned: Coming | null;
}

const SPLITS = [
  /^(?<a>.+?) on the (?<x>private|public) site,? (?:and )?(?<b>.+) on the (?<y>private|public) one\.?$/,
  /^on the (?<x>private|public) site,? (?<a>.+), (?:and )?on the (?<y>private|public) one,? (?<b>.+?)\.?$/,
  /^the (?<x>private|public) site (?<a>.+), (?:and )?the (?<y>private|public) one (?<b>.+?)\.?$/,
];

/** "The name: A on the private site, B on the public one" → the name, A, B. A line not written like that → null, never a guess. */
export function splitDifferent(line: string): { feature: string; private: string; public: string } | null {
  const m = line.match(/^(.+?): (.+)$/);
  if (!m) return null;
  for (const re of SPLITS) {
    const g = m[2]!.match(re)?.groups;
    if (g && g.x !== g.y) return { feature: m[1]!, private: g.x === 'private' ? g.a! : g.b!, public: g.x === 'public' ? g.a! : g.b! };
  }
  return null;
}

/** The part of the site: the first word of the line's id ("slate-live" → "Slate"); no id → Other. */
export const groupOf = (id: string | undefined) => {
  const w = id?.split('-')[0];
  return w ? w[0]!.toUpperCase() + w.slice(1) : OTHER;
};

/** Every row of a project's table: SITES.md's lines (none when it has no readable file), then what is planned for one site. */
export function siteRows(p: Project): SiteRow[] {
  const s = p.sites && !p.sites.error ? (p.sites as Sites) : null;
  const row = (kind: SiteRow['kind'], line: string): SiteRow => {
    const d = kind === 'different' ? splitDifferent(line) : null;
    const base = { kind, list: LIST[kind], line, group: groupOf(s!.ids?.[line]), planned: null };
    if (kind === 'different') return { ...base, feature: d?.feature ?? line, private: d?.private ?? NOT_SAME, public: d?.public ?? NOT_SAME };
    return { ...base, feature: line, private: kind === 'private', public: kind === 'public' };
  };
  return [
    ...(s ? [...s.privateOnly.map((l) => row('private', l)), ...s.publicOnly.map((l) => row('public', l)), ...(s.different ?? []).map((l) => row('different', l))] : []),
    ...comingItems(p).map((c): SiteRow => {
      const feature = c.item.short ?? c.item.title;
      return { kind: c.only, list: LIST.planned, line: c.item.id ? `${c.item.id} — ${feature}` : feature, feature, private: c.only === 'private' && 'planned', public: c.only === 'public' && 'planned', group: OTHER, planned: c };
    }),
  ];
}

export const filterRows = (rows: SiteRow[], f: SiteFilter) => (f === 'all' ? rows : rows.filter((r) => r.kind === f));

/** The rows under their headings, in the order the file first names each; Other last. */
export function rowGroups(rows: SiteRow[]): { name: string; rows: SiteRow[] }[] {
  const names = [...new Set(rows.map((r) => r.group))].sort((a, b) => Number(a === OTHER) - Number(b === OTHER));
  return names.map((name) => ({ name, rows: rows.filter((r) => r.group === name) }));
}

export const ASK = { putPublic: 'Put this on the public site too', offPublic: 'Take this off the public site', privateOnly: 'Make it private only' } as const;

/** The ready-made sentences that make sense for a row ("Something else…" is always there). Taking a different one off the public site is the same as making it private only, so that is said once. */
export function asksFor(r: SiteRow): string[] {
  if (r.kind === 'private') return [ASK.putPublic];
  if (r.kind === 'different' || r.planned) return [ASK.privateOnly];
  return [ASK.offPublic, ASK.privateOnly];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The newest wish about this row that is still in the project's ideas: "asked 28 Dec" and the words; null = none. */
export function askedOf(r: SiteRow, ideas: Idea[]): { text: string; words: string } | null {
  const start = siteChangeStart(r.list, r.line);
  const idea = ideas.findLast((i) => i.title.startsWith(start));
  if (!idea) return null;
  const said = idea.title.slice(start.length);
  const d = said.match(/^(.*)\s\(\d{4}-(\d\d)-(\d\d)\)/);
  return { text: d ? `asked ${Number(d[3])} ${MONTHS[Number(d[2]) - 1]}` : 'asked', words: d?.[1] ?? said };
}
