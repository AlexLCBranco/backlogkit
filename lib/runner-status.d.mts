import type { RunEntry } from './run-list.mjs'

export const RUNNER_STATUS: 'RUNNER_STATUS.md'
export type LineState = 'waiting' | 'building' | 'built' | 'stopped' | 'skipped' | 'not reached' | 'cut off'
export const RUN_STATES: RunnerStatus['state'][]
/** BL-65: 'continued after a cut-off' */
export const CONTINUED: string
/** BL-75: 'Answered during the run' */
export const ANSWERED: string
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
  /** BL-65: built again by the run after a cut-off. */
  continued?: boolean
  /** BL-75: it stopped on a question that was answered during the run, so it came back (once). */
  again?: boolean
  /** BL-67: a batch stopped after its session: its IDs the runner did not find in BUILT.md; missing = not checked (an old file). */
  notBuilt?: string[]
  /** BL-67: the same check: its IDs that are in BUILT.md. */
  builtIds?: string[]
}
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
  lines: StatusLine[]
}
export function scrub(text: string | null | undefined): string
export function runnerStatusText(s: RunnerStatus): string
export function parseRunnerStatus(text: string | null | undefined): RunnerStatus | null
export function cutOffStatus(s: RunnerStatus | null | undefined, now?: string): RunnerStatus | null
export function cutOffLine(s: RunnerStatus | null | undefined): StatusLine | null
