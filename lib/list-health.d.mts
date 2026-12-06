import type { BuiltDay, Idea, Section } from './lists.mjs'

export type ListProblemKind = 'both' | 'twice' | 'prefix' | 'short' | 'reason'
export interface ListProblem { kind: ListProblemKind; repo: string | null; id: string; file: string; text: string; copy: string; idea?: Idea }
export function declaredPrefix(backlog: string | null | undefined): string | null
export function listProblems(a: { repo?: string | null; prefix?: string | null; planned?: Section[]; built?: BuiltDay[]; ideas?: Idea[]; unassigned?: Idea[] }): ListProblem[]
export function allListProblems(data: { projects: { repo: string; error: string | null; prefix?: string | null; planned: Section[]; built: BuiltDay[]; ideas: Idea[] }[]; unassigned?: { ideas: Idea[] } }): ListProblem[]
export function parserProblems(data: { projects: { repo: string; error: string | null; parseError?: string | null; planned: Section[]; built: BuiltDay[]; ideas: Idea[] }[]; unassigned?: { ideas: Idea[] } }): string[]
