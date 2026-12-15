// BL-47: the Going public page's words and order. Pure functions; the page is src/GoPublicPage.tsx.
import type { Data, GoPublic, GoPublicStep, Project } from './types';

export const EMPTY_GO_PUBLIC = 'No site is getting ready to go public yet.';
export const NO_STEPS = 'This file has no steps list.';

/** The projects with a GO_PUBLIC.md, in the site's usual project order (the caller passes living projects only). */
export const goingPublic = (data: Data): (Project & { goPublic: GoPublic })[] =>
  data.projects.filter((p): p is Project & { goPublic: GoPublic } => !!p.goPublic);

/** "3 steps left", "1 step left", or "Ready to post" when none are open. */
export function stepsLeft(g: GoPublic): string {
  const n = g.steps.filter((s) => !s.done).length;
  return n === 0 ? 'Ready to post' : `${n} ${n === 1 ? 'step' : 'steps'} left`;
}

/** Open steps first, then done ones; each kept in file order. */
export const openSteps = (g: GoPublic): GoPublicStep[] => g.steps.filter((s) => !s.done);
export const doneSteps = (g: GoPublic): GoPublicStep[] => g.steps.filter((s) => s.done);

// BL-53: the owner's own open steps ("You") come first, then the build steps; both in file order.
export const myOpenSteps = (g: GoPublic): GoPublicStep[] => openSteps(g).filter((s) => s.who === 'You');
export const buildOpenSteps = (g: GoPublic): GoPublicStep[] => openSteps(g).filter((s) => s.who !== 'You');

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "Waiting on you: 5 steps across 2 sites", or null when no site waits on the owner. */
export function waitingOnYou(list: { goPublic: GoPublic }[]): string | null {
  const counts = list.map((p) => myOpenSteps(p.goPublic).length).filter((n) => n > 0);
  const n = counts.reduce((a, b) => a + b, 0);
  return n ? `Waiting on you: ${plural(n, 'step', 'steps')} across ${plural(counts.length, 'site', 'sites')}` : null;
}

/** What shows after a step whose "[notes: <heading>]" names no heading in the file. */
export const missingSection = (heading: string) => `(notes section not found: ${heading})`;
