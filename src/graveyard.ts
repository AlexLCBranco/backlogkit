// BL-44: dead projects (status "dead" in projects.json) leave every page and show only on the Graveyard.
// Pure functions; the page is src/GraveyardPage.tsx.
import type { Data, Project } from './types';

export const isDead = (p: Pick<Project, 'status'>) => p.status === 'dead';

/** The data every page but the Graveyard sees: dead projects, and everything read from their repos, left out. */
export function living(data: Data): Data {
  if (!data.projects.some(isDead)) return data;
  return { ...data, projects: data.projects.filter((p) => !isDead(p)) };
}

export const deadProjects = (data: Data) => data.projects.filter(isDead);

/** "3 planned, 12 built, 2 ideas. None will be built." */
export function tombCounts(p: Project): string {
  const planned = p.planned.filter((s) => s.kind !== 'other').reduce((n, s) => n + s.items.length, 0);
  const built = p.built.reduce((n, d) => n + d.items.length, 0);
  return `${planned} planned, ${built} built, ${p.ideas.length} ${p.ideas.length === 1 ? 'idea' : 'ideas'}. None will be built.`;
}

export const graveyardLine = (repo: string) => `${repo} is in the Graveyard.`;
export const EMPTY_GRAVEYARD = 'Nobody has died yet.';
