// BL-62: RUNNER_STATUS.md, in this repo on main: what the build runner is doing, as it last reported it. The runner
// writes it (scripts/build-runner.ts) at four moments only: a run starts, a batch's session starts, a batch ends
// (built / stopped / skipped), the run ends. The site reads it in the /api/projects answer and shows it in the Run list
// box. This repo is public: repo names, batch letters, IDs, versions, times and fixed words only, never a folder path
// or anything else from the PC (a session's last line is scrubbed of anything that looks like a path). Never throws.
//
//   Run: running                     running | ended
//   Started: 2026-12-16T00:30:00.000Z
//   Updated: 2026-12-16T00:31:00.000Z   (the last report: the site says "last report <time>", never "live")
//   Ended: -                         (the time, once the run has ended)
//   Session time limit: 180 min      (the config's sessionTimeoutMinutes: the site's "no word since" uses it)
//   - footykit Batch J: FK-76 → built: 0.87.0
//   - calendarkit Batch K: CK-34 → stopped: <the session's last line>
//   - boardkit BD-9 → skipped: already built (v1.2.0).
//   - gauntlet Batch N: GT-60 → building: 2026-12-16T00:31:00.000Z   (since when)
//   - selfchat Batch A: SC-1 → waiting
//   - rotationkit Batch K: RK-37 → not reached: rotationkit stopped at …
//
// BL-63: a line may carry its minutes in brackets before the arrow: the guess, read when the run starts (the batch's
// items' build estimates plus the suite once; "none" when an item has no readable estimate), and, once it is finished
// (built / stopped / skipped), the minutes it really took:
//   - calendarkit Batch S: CK-101 (guess 45 min, took 37 min) → built: 1.156.0
//   - boardkit BD-9 (guess none) → waiting
// An old file without brackets is still read (guess and took are then left out: the page counts batches only).
import { parseRunListLine, runListLine } from './run-list.mjs'

export const RUNNER_STATUS = 'RUNNER_STATUS.md'
export const LINE_STATES = ['waiting', 'building', 'built', 'stopped', 'skipped', 'not reached']

/** At most this many characters of a reason (a session's last line) are written. */
const MAX_WHY = 200

/**
 * A reason as it may be written to a public file: one line, nothing that looks like a folder path (C:\…, /home/…,
 * ~/…, \\server\…) and no user folder name, at most 200 characters.
 */
export function scrub(text) {
  return String(text ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/(?:[A-Za-z]:|\\\\[^\s\\/]+)[\\/][^\s"'`<>|]*/g, '(a path)')
    .replace(/(?:^|(?<=[\s("'`=]))(?:~|\.{1,2})?[\\/](?:[^\s"'`<>|\\/]+[\\/])+[^\s"'`<>|]*/g, '(a path)')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_WHY)
}

const iso = (v) => (v && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null)

const wholeMin = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null)

/** BL-63: " (guess 45 min, took 37 min)", " (guess none)", or "" when the line carries no guess (an old run). */
function minutesText(l) {
  if (l.guess === undefined) return ''
  const g = wholeMin(l.guess)
  const t = wholeMin(l.took)
  return ` (guess ${g === null ? 'none' : `${g} min`}${t === null ? '' : `, took ${t} min`})`
}

/**
 * The file for a status: { state: 'running' | 'ended', startedAt, updatedAt, endedAt (or null), timeoutMinutes,
 * lines: [{ entry: { repo, letter, ids }, state: one of LINE_STATES, detail (version, reason or since-time; or null) }] }.
 */
export function runnerStatusText(s) {
  const lineOf = (l) => {
    const state = LINE_STATES.includes(l.state) ? l.state : 'waiting'
    const detail = state === 'building' ? iso(l.detail) : state === 'built' ? (/^\d+\.\d+\.\d+$/.test(String(l.detail ?? '')) ? l.detail : null) : l.detail ? scrub(l.detail) : null
    return `${runListLine(l.entry)}${minutesText(l)} → ${state}${detail ? `: ${detail}` : ''}`
  }
  return `${[
    '# Runner status',
    '',
    'What the build runner on the PC last reported. The runner writes this file (when a run starts, when a batch starts,',
    'when a batch ends, when the run ends); BacklogKit shows it in the Run list box. Names, IDs, versions and times only.',
    '',
    `Run: ${s.state === 'ended' ? 'ended' : 'running'}`,
    `Started: ${iso(s.startedAt) ?? '-'}`,
    `Updated: ${iso(s.updatedAt) ?? '-'}`,
    `Ended: ${iso(s.endedAt) ?? '-'}`,
    `Session time limit: ${Math.max(1, Math.round(Number(s.timeoutMinutes) || 180))} min`,
    '',
    ...s.lines.map(lineOf),
  ].join('\n')}\n`
}

/** RUNNER_STATUS.md's text → the status (see runnerStatusText), or null when there is no file or no readable run in it. */
export function parseRunnerStatus(text) {
  if (typeof text !== 'string') return null
  let state = null
  let startedAt = null
  let updatedAt = null
  let endedAt = null
  let timeoutMinutes = 180
  const lines = []
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim()
    let m
    if ((m = /^Run: (running|ended)$/.exec(line))) state = m[1]
    else if ((m = /^Started: (\S+)$/.exec(line))) startedAt = iso(m[1])
    else if ((m = /^Updated: (\S+)$/.exec(line))) updatedAt = iso(m[1])
    else if ((m = /^Ended: (\S+)$/.exec(line))) endedAt = iso(m[1])
    else if ((m = /^Session time limit: (\d+) min$/.exec(line))) timeoutMinutes = Number(m[1])
    else if ((m = /^(- .+?)(?: \(guess (none|\d+ min)(?:, took (\d+) min)?\))? → (waiting|building|built|stopped|skipped|not reached)(?:: (.*))?$/.exec(line))) {
      const entry = parseRunListLine(m[1])
      if (!entry) continue
      const l = { entry, state: m[4], detail: m[5]?.trim() || null }
      if (m[2]) {
        l.guess = m[2] === 'none' ? null : parseInt(m[2], 10)
        l.took = m[3] === undefined ? null : Number(m[3])
      }
      lines.push(l)
    }
  }
  if (!state || !startedAt || !updatedAt) return null
  return { state, startedAt, updatedAt, endedAt, timeoutMinutes, lines }
}
