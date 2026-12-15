export const RUN_LIST: string
export const RUN_LIST_MAX: number
/** One batch on the run list: a lettered batch with its IDs, or (letter null) one item that is in no batch. */
export interface RunEntry { repo: string; letter: string | null; ids: string[] }
export interface RunList { entries: RunEntry[]; bad: string[] }
export function runListLine(e: RunEntry): string
export function parseRunListLine(line: string): RunEntry | null
export function runEntryKey(e: RunEntry): string
export function parseRunList(text: string | null | undefined): RunList
export function runListText(entries: RunEntry[]): string
