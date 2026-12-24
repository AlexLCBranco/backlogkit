export interface Check { pid: number; boot: number; repo: string; since: number | null; runner: boolean }
export interface Ticket extends Check { file: string; since: number }
export const LOCK: string
export const RUNNER_ENV: 'BACKLOGKIT_RUNNER'
export function queueOf(lock?: string): string
export function lockText(repo: string, pid?: number, boot?: number): string
export function readLock(text: string): Check | null
export function leftOver(text: string): boolean
export function lockNow(file?: string): Check | null
export function queueNow(dir?: string, drop?: boolean): Ticket[]
export function waitingLine(holder: string | null, ahead: number, ms: number): string
