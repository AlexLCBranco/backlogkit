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
