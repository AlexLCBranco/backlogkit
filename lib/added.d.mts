import type { BuiltDay, Idea, Section } from './lists.mjs'

export const SNAPSHOT: { backlog: string; built: string; ideas: string }
export interface AddedItem { id: string; title: string; where: 'plan' | 'built' }
export interface AddedIdea { id: string; title: string }
/** BL-41: what a project's lists hold now that the last daily snapshot did not. ideas null = can't tell the ideas. */
export interface AddedToday { since: string | null; items: AddedItem[]; ideas: AddedIdea[] | null }
export interface Snapshot { items: Map<string, Set<string>>; ideas: Map<string, Set<string>> | null; skipped(repo: string): boolean; skippedIdeas(repo: string): boolean }
export function notRead(projects: { repo: string; error: string | null }[]): string[]
export function allIdeas(data: { projects: { repo: string; error: string | null; ideas: Idea[] }[] }): string
export function parseSnapshot(texts: { backlog?: string | null; built?: string | null; ideas?: string | null }): Snapshot | null
export function addedToday(project: { repo: string; error: string | null; planned: Section[]; built: BuiltDay[]; ideas: Idea[] }, snapshot: Snapshot | null, since?: string | null): AddedToday | null
