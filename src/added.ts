// BL-41: the words of "Added today" (the counting is lib/added.mjs; the page is AddedToday.tsx).
import type { AddedToday, Data, Project } from './types';

export const ADDED_HELP = 'Count these against what you sent to the chat. A missing one was never written down.';
export const ADDED_UNKNOWN = 'Can’t tell what was added today';
export const IDEAS_UNKNOWN = 'Can’t tell which ideas were added today yet. That starts with the next daily snapshot.';
/** Where the owner makes a new snapshot when the last one can't be read. */
export const SNAPSHOT_RUN = 'https://github.com/AlexLCBranco/backlogkit/actions/workflows/all-built.yml';

const two = (n: number) => String(n).padStart(2, '0');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Since 06:17 today (the last daily snapshot)", in the viewer's own time; an unknown time is left out. */
export function sinceText(since: string | null | undefined, now: Date): string {
  const at = since ? new Date(since) : null;
  if (!at || Number.isNaN(at.getTime())) return 'Since the last daily snapshot';
  const dayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((dayOf(now) - dayOf(at)) / 86_400_000);
  const day = days === 0 ? 'today' : days === 1 ? 'yesterday' : `on ${at.getDate()} ${MONTHS[at.getMonth()]}`;
  return `Since ${two(at.getHours())}:${two(at.getMinutes())} ${day} (the last daily snapshot)`;
}

/** The snapshot is more than a day and a half old (a daily run was missed): the list then holds more than today. */
export function staleSnapshot(since: string | null | undefined, now: Date): boolean {
  const at = since ? Date.parse(since) : NaN;
  return !Number.isNaN(at) && now.getTime() - at > 36 * 3_600_000;
}
export const STALE_TEXT = 'That is more than a day ago, so this list holds more than today.';

export interface AddedGroup { repo: string; added: AddedToday }
export interface AddedView {
  /** The plan and built snapshot could be read. */
  readable: boolean;
  since: string | null;
  /** Projects with something added, in the page's project order. */
  groups: AddedGroup[];
  items: number;
  projects: number;
  ideas: number;
  /** No ideas snapshot yet: the ideas can't be told. */
  ideasUnknown: boolean;
  /** Projects whose lists exist but can't be compared (unread now, or unread by the snapshot). */
  unknown: string[];
}

/** What "Added today" shows for the chosen projects (none chosen = all). */
export function addedView(data: Pick<Data, 'snapshot' | 'projects'>, selected: string[] = []): AddedView {
  const projects = data.projects.filter((p) => !selected.length || selected.includes(p.repo));
  const groups = projects.flatMap((p) => (p.addedToday && p.addedToday.items.length + (p.addedToday.ideas?.length ?? 0) > 0 ? [{ repo: p.repo, added: p.addedToday }] : []));
  const readable = !!data.snapshot?.readable;
  return {
    readable,
    since: data.snapshot?.since ?? null,
    groups,
    items: groups.reduce((n, g) => n + g.added.items.length, 0),
    projects: groups.filter((g) => g.added.items.length).length,
    ideas: groups.reduce((n, g) => n + (g.added.ideas?.length ?? 0), 0),
    ideasUnknown: readable && !data.snapshot?.ideas,
    unknown: readable ? projects.filter((p) => p.github && !p.addedToday).map((p) => p.repo) : [],
  };
}

/** "Added today: 27 in 3 projects · Ideas added today: 3" (a part at 0 is left out; both at 0 → ''). */
export function addedLine(v: Pick<AddedView, 'items' | 'projects' | 'ideas'>): string {
  return [v.items ? `Added today: ${v.items} in ${v.projects} ${v.projects === 1 ? 'project' : 'projects'}` : '', v.ideas ? `Ideas added today: ${v.ideas}` : ''].filter(Boolean).join(' · ');
}

/** One project's own line: "Added today: 12 · Ideas added today: 3" ('' at 0; null = can't tell). */
export function projectAddedLine(p: Pick<Project, 'addedToday' | 'github' | 'noFiles'>): string | null {
  if (!p.github || p.noFiles) return '';
  const a = p.addedToday;
  if (!a) return null;
  return [a.items.length ? `Added today: ${a.items.length}` : '', a.ideas?.length ? `Ideas added today: ${a.ideas.length}` : ''].filter(Boolean).join(' · ');
}
