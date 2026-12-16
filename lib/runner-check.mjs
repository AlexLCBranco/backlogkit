// BL-58: RUNNER_CHECK.md, in this repo on main: the build runner's last check of the owner's PC. The runner writes it
// (scripts/build-runner.ts, every run, every --dry-run and --check); the site reads it in the /api/projects answer and
// shows one line in the Run list box. This repo is public: repo names and fixed plain reasons only, never a folder
// path, a user name or anything else from the PC. Never throws.
//
//   Checked: 2026-12-15T21:40:00.000Z
//   Model: Opus 5.5, Medium (accepted by Claude Code)
//   On the run list: footykit, selfchat
//   Start button: set up          (BL-59: the backlogkit-runner: link type is registered on that PC)
//   - footykit: ready
//   - selfchat: not ready: no folder in the runner's config
//   - backlogkit: own repo
export const RUNNER_CHECK = 'RUNNER_CHECK.md'

/** The fixed reasons a repo is not ready (the only reason words ever written). */
export const NOT_READY = {
  'no-config': "no folder in the runner's config",
  missing: 'the folder does not exist',
  branch: 'the folder is not on main',
  dirty: 'the folder has changes that are not committed',
  'not-git': 'the folder is not a git repo',
}

/** How the model check went: the words written after the model's name. */
export const MODEL_STATE = {
  accepted: 'accepted by Claude Code',
  refused: 'refused by Claude Code: the runner starts no session',
  unchecked: 'not checked',
  default: 'nothing set, so nothing to check',
}

const NAME = /^[A-Za-z0-9._-]{1,100}$/
const safeName = (n) => (NAME.test(String(n)) ? String(n) : '(a repo name that cannot be written here)')
const safeWords = (s) => String(s ?? '').replace(/[\r\n]+/g, ' ').replace(/[\\/:]/g, ' ').slice(0, 80).trim()

/**
 * The file for one check. check = { checkedAt (ISO), model: { text, state }, listed: [repo] | null (null = the run
 * list was not read), button: boolean (BL-59), repos: [{ repo, state: 'ready' | 'own' | <a NOT_READY key> }] }.
 */
export function runnerCheckText(check) {
  const repoLine = (r) =>
    r.state === 'ready' ? `- ${safeName(r.repo)}: ready` : r.state === 'own' ? `- ${safeName(r.repo)}: own repo` : `- ${safeName(r.repo)}: not ready: ${NOT_READY[r.state] ?? 'unknown'}`
  return `${[
    '# Runner check',
    '',
    "The build runner's last check of the PC (`scripts\\build-runner.cmd --check`, or any run). The runner writes this file; BacklogKit shows it in the Run list box.",
    'Repo names and plain reasons only: never a folder path or anything else from the PC.',
    '',
    `Checked: ${check.checkedAt}`,
    `Model: ${safeWords(check.model.text)} (${MODEL_STATE[check.model.state] ?? MODEL_STATE.unchecked})`,
    `On the run list: ${check.listed === null ? '(not read)' : check.listed.length ? check.listed.map(safeName).join(', ') : '(empty)'}`,
    `Start button: ${check.button ? 'set up' : 'not set up'}`,
    '',
    ...check.repos.map(repoLine),
  ].join('\n')}\n`
}

const REASONS = Object.fromEntries(Object.entries(NOT_READY).map(([k, v]) => [v, k]))

/**
 * RUNNER_CHECK.md's text → { checkedAt, model, modelState, listed, button (BL-59; false when the file does not say), repos: [{ repo, state, reason }] }; null when there
 * is no file or no "Checked:" time in it. reason = the plain words for a repo that is not ready.
 */
export function parseRunnerCheck(text) {
  if (typeof text !== 'string') return null
  let checkedAt = null
  let model = null
  let modelState = null
  let listed = null
  let button = false
  const repos = []
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim()
    let m
    if ((m = /^Checked: (\S+)$/.exec(line)) && !Number.isNaN(Date.parse(m[1]))) checkedAt = new Date(m[1]).toISOString()
    else if ((m = /^Model: (.*) \(([^()]*)\)$/.exec(line))) {
      model = m[1]
      modelState = Object.keys(MODEL_STATE).find((k) => MODEL_STATE[k] === m[2]) ?? null
    } else if ((m = /^On the run list: (.*)$/.exec(line))) listed = m[1] === '(not read)' ? null : m[1] === '(empty)' ? [] : m[1].split(', ').filter((n) => NAME.test(n))
    else if ((m = /^Start button: (set up|not set up)$/.exec(line))) button = m[1] === 'set up'
    else if ((m = /^- ([A-Za-z0-9._-]{1,100}): (ready|own repo|not ready: (.+))$/.exec(line))) {
      if (m[2] === 'ready') repos.push({ repo: m[1], state: 'ready', reason: null })
      else if (m[2] === 'own repo') repos.push({ repo: m[1], state: 'own', reason: null })
      else repos.push({ repo: m[1], state: REASONS[m[3]] ?? 'unknown', reason: m[3] })
    }
  }
  return checkedAt ? { checkedAt, model, modelState, listed, button, repos } : null
}
