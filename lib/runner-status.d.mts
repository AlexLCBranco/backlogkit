import type { RunEntry } from './run-list.mjs'

export const RUNNER_STATUS: 'RUNNER_STATUS.md'
export type LineState = 'waiting' | 'building' | 'built' | 'stopped' | 'skipped' | 'not reached'
export const LINE_STATES: LineState[]
export interface StatusLine {
  entry: RunEntry
  state: LineState
  /** built: the version; stopped / skipped / not reached: why; building: since when (ISO); else null. */
  detail: string | null
  /** BL-63: the guessed minutes, read when the run started; null = no guess (an item had no estimate); missing = an old file. */
  guess?: number | null
  /** BL-63: a finished line's real minutes (built, stopped, skipped); null = not finished; missing = an old file. */
  took?: number | null
}
export interface RunnerStatus {
  state: 'running' | 'ended'
  startedAt: string
  updatedAt: string
  endedAt: string | null
  timeoutMinutes: number
  lines: StatusLine[]
}
export function scrub(text: string | null | undefined): string
export function runnerStatusText(s: RunnerStatus): string
export function parseRunnerStatus(text: string | null | undefined): RunnerStatus | null
