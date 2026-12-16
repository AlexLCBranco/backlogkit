export const RUNNER_CHECK: string
export type NotReady = 'no-config' | 'missing' | 'branch' | 'dirty' | 'not-git'
export const NOT_READY: Record<NotReady, string>
export type ModelState = 'accepted' | 'refused' | 'unchecked' | 'default'
export const MODEL_STATE: Record<ModelState, string>
export type RepoState = 'ready' | 'own' | NotReady
export interface CheckInput { checkedAt: string; model: { text: string; state: ModelState }; listed: string[] | null; button: boolean; repos: { repo: string; state: RepoState }[] }
export interface RunnerCheck {
  checkedAt: string
  model: string | null
  modelState: ModelState | null
  /** The run list's repos when the check ran; null = it was not read. */
  listed: string[] | null
  /** BL-59: the Start button (the backlogkit-runner: link type) is set up on that PC. */
  button: boolean
  repos: { repo: string; state: RepoState | 'unknown'; reason: string | null }[]
}
export function runnerCheckText(check: CheckInput): string
export function parseRunnerCheck(text: string | null | undefined): RunnerCheck | null
