import type { BuiltDay, Idea, Section } from './lists.mjs'

export type ListProblemKind = 'both' | 'twice' | 'prefix' | 'short' | 'reason' | 'missing'
export interface ListProblem { kind: ListProblemKind; repo: string | null; id: string; file: string; text: string; copy: string; idea?: Idea }
export function declaredPrefix(backlog: string | null | undefined): string | null
export function highestNumber(prefix: string | null | undefined, ...texts: (string | null | undefined)[]): number
export function listProblems(a: { highest?: number; dropped?: string[]; repo?: string | null; prefix?: string | null; planned?: Section[]; built?: BuiltDay[]; ideas?: Idea[]; unassigned?: Idea[] }): ListProblem[]
export function allListProblems(data: { projects: { repo: string; error: string | null; prefix?: string | null; highest?: number; dropped?: string[]; planned: Section[]; built: BuiltDay[]; ideas: Idea[] }[]; unassigned?: { ideas: Idea[] } }): ListProblem[]
export function parserProblems(data: { projects: { repo: string; error: string | null; parseError?: string | null; planned: Section[]; built: BuiltDay[]; ideas: Idea[] }[]; unassigned?: { ideas: Idea[] } }): string[]
