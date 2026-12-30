export class MoveError extends Error {}
export const ID_RE: RegExp
export function refuseTableRow(bl: string[], id: string): void
export function idPrefix(backlog: string | null, built: string | null): string | null
export function nextId(prefix: string, ...texts: (string | null | undefined)[]): string
export function ideaToHeld(a: { ideasText: string | null; ideaId: string; backlog: string | null; built: string | null }): { ideas: string; backlog: string; id: string; title: string }
export function cutIdea(ideasText: string | null, ideaId: string): { ideas: string; text: string }
export function heldToReady(a: { backlog: string | null; id: string }): { backlog: string; title: string }
export const ALREADY_ANSWERED: string
export const QUESTION_CHANGED: string
export function answerBlocked(a: { backlog: string | null; id: string; answer: string; date: string; question?: string }): { backlog: string; question: string; left: number }
export const REASONS: string[]
export function setWhy(ideasText: string | null, ideaId: string, why: string): { ideas: string; changed: boolean }
/** BL-88: how an idea about one line of the Public vs private page starts, up to the owner's words. */
export function siteChangeStart(list: string, line: string): string
export function addSiteChange(a: { ideasText: string | null; backlog: string | null; built: string | null; repo: string; list: string; line: string; words: string; date: string }): { ideas: string; id: string }
export const LETTERS: string
export function nextLetter(items: { batch: string | null }[], skip?: unknown): string | null
export function setBatch(a: { backlog: string | null; id: string; batch: string }): { backlog: string; letter: string | null; message: string }
export function ordinal(n: number): string
export function orderBatch(a: { backlog: string | null; batch: string; to: 'top' | 'up' | 'down'; ready?: string[] }): { backlog: string; message: string; warnings: string[] }
export const MAX_BATCH: number
export interface BatchProblem { count: number; tooBig: boolean; split: boolean }
export function batchProblems(items: { batch: string | null }[]): Map<string, BatchProblem>
export function fixBatch(a: { backlog: string | null; batch: string; fix: 'split' | 'together' }): { backlog: string; message: string; letter: string | null }
export function cutPlanned(a: { backlog: string | null; built: string | null; id: string }): { backlog: string; title: string }
