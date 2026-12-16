export const LIVE_FILES: string[]
export function onlyRunList(files: string[]): boolean
export function changedFiles(base: string, cwd?: string): string[] | null
export function decide(env?: Record<string, string | undefined>, cwd?: string): 0 | 1
