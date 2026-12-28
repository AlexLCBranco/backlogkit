import type { RunEntry } from './run-list.mjs'

export const RUNNER_STATUS: 'RUNNER_STATUS.md'
export type LineState = 'waiting' | 'building' | 'built' | 'stopped' | 'skipped' | 'not reached' | 'cut off'
export const RUN_STATES: RunnerStatus['state'][]
/** BL-65: 'continued after a cut-off' */
export const CONTINUED: string
/** BL-75: 'Answered during the run' */
export const ANSWERED: string
/** BL-79: 'Skipped at first · folder was ready at the end' */
export const LATE: string
/** BL-66: 10 */
export const SAVE_EVERY_MINUTES: number
export const LINE_STATES: LineState[]
/** BL-67: 200; a reason cut to fit ends with "…". */
export const MAX_WHY: number
export interface StatusLine {
  entry: RunEntry
  state: LineState
  /** built: the version; stopped / skipped / not reached: why; building: since when (ISO); else null. */
  detail: string | null
  /** BL-63: the guessed minutes, read when the run started; null = no guess (an item had no estimate); missing = an old file. */
  guess?: number | null
  /** BL-63: a finished line's real minutes (built, stopped, skipped); null = not finished; missing = an old file. */
  took?: number | null
  /** BL-83: the batch's items when its session started, when they are not the ones it was picked with (entry.ids); missing = the same, or not started. */
  nowIds?: string[]
  /** BL-84: items of the batch that were not built, and why; missing = none. */
  leftOut?: LeftOutItem[]
  /** BL-65: built again by the run after a cut-off. */
  continued?: boolean
  /** BL-75: it stopped on a question that was answered during the run, so it came back (once). */
  again?: boolean
  /** BL-79: skipped at first for its folder, which was ready when the runner looked again at the end of the run. */
  late?: boolean
  /** BL-67: a batch stopped after its session: its IDs the runner did not find in BUILT.md; missing = not checked (an old file). */
  notBuilt?: string[]
  /** BL-67: the same check: its IDs that are in BUILT.md. */
  builtIds?: string[]
  /** BL-80: a stopped batch: the work it left on the PC; missing = none, or an old file. */
  left?: Left
  /** BL-78: whole minutes its session stood in line for the PC's full check (while it stands there now: before that). */
  waited?: number
  /** BL-78: building: it stands in line now, since when (ISO). */
  waitingSince?: string
  /** BL-78: the repo that has the full check while it waits; missing = nobody has it right now. */
  waitingFor?: string
}
/** BL-84: an item of a batch its session did not build: stuck, left by the session, or gone from the backlog. */
export interface LeftOutItem { id: string; why: 'blocked' | 'not built' | 'not in the plan' }
export function leftOutText(out: LeftOutItem[] | undefined): string
/** BL-83: the IDs a line's session was told to build. */
export function toldIds(l: Pick<StatusLine, 'entry' | 'nowIds'>): string[]
export function sameIds(a: string[], b: string[]): boolean
/** BL-80: what a stopped batch left on the PC: commits not pushed, its IDs in BUILT.md there, changed files (git status lines; more: how many are not listed). */
export interface Left { commits: number; ids: string[]; files?: string[]; more?: number }
export function leftBehind(entry: RunEntry, left: Left | null | undefined): { short: string; text: string; say: string } | null
export function leftSentence(entry: RunEntry, left: Left | null | undefined): string | null
/** BL-78: who has the PC's full check, and since when (ISO). */
export interface FullCheckNow { repo: string; since: string }
export interface RunnerStatus {
  state: 'running' | 'ended' | 'cut off'
  /** BL-65: a cut-off run: the time of its last report (when it was cut off). Only when state is 'cut off'. */
  cutOffAt?: string
  startedAt: string
  updatedAt: string
  endedAt: string | null
  timeoutMinutes: number
  /** BL-66: the runner saves the file this often while a batch builds; missing = an old runner (no saves between). */
  saveEveryMinutes?: number
  /** BL-66: when Claude last did a step in the session being built (ISO), as of the last save; missing = an old runner. */
  lastSignAt?: string
  /** BL-78: who had the PC's full check at the last report; missing = nobody. */
  fullCheck?: FullCheckNow
  lines: StatusLine[]
}
export function scrub(text: string | null | undefined): string
export function runnerStatusText(s: RunnerStatus): string
export function parseRunnerStatus(text: string | null | undefined): RunnerStatus | null
export function cutOffStatus(s: RunnerStatus | null | undefined, now?: string): RunnerStatus | null
export function cutOffLine(s: RunnerStatus | null | undefined): StatusLine | null
