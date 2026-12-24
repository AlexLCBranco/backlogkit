export const RUNNER_CHECK: string
export const MAX_FILES: number
export function safeFile(line: string): string
export type NotReady = 'no-config' | 'missing' | 'branch' | 'dirty' | 'not-git'
export const NOT_READY: Record<NotReady, string>
export type ModelState = 'accepted' | 'refused' | 'unchecked' | 'default'
export const MODEL_STATE: Record<ModelState, string>
export type RepoState = 'ready' | 'own' | NotReady
export interface CheckInput { checkedAt: string; model: { text: string; state: ModelState }; listed: string[] | null; button: boolean; repos: { repo: string; state: RepoState; files?: string[] }[] }
export interface RunnerCheck {
  checkedAt: string
  model: string | null
  modelState: ModelState | null
  /** The run list's repos when the check ran; null = it was not read. */
  listed: string[] | null
  /** BL-59: the Start button (the backlogkit-runner: link type) is set up on that PC. */
  button: boolean
  /** files: BL-64, a not-committed folder's changed files (git status lines, at most MAX_FILES); more: how many more. */
  repos: { repo: string; state: RepoState | 'unknown'; reason: string | null; files?: string[]; more?: number }[]
}
export function runnerCheckText(check: CheckInput): string
export function parseRunnerCheck(text: string | null | undefined): RunnerCheck | null
