// BL-62: RUNNER_STATUS.md, in this repo on the runner-state branch (BL-71): what the build runner is doing, as it last reported it. The runner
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
//
// BL-65: a run that was cut off (the PC went off, or its window was closed) leaves "Run: running". The next run of the
// run list finds that and first saves it as "Run: cut off" with "Cut off: <the time of its last report>"; its
// "building" line becomes "cut off" and its "waiting" lines "not reached". A line the new run builds again after the
// cut-off carries "[continued after a cut-off]" before the arrow:
//   - gauntlet Batch R: GT-70 (guess 50 min) [continued after a cut-off] → building: 2026-12-17T09:00:00.000Z
//
// BL-66: while a batch builds the runner also saves the file every 10 min, with two more header lines:
//   Saved every: 10 min while a batch builds   (the site's "no word since" then shows after 2 × 10 + 5 = 25 min)
//   Last sign of life: 2026-12-17T13:36:00.000Z   (when Claude last did a step in the session being built)
// An old file without them is read as before (the site waits the session time limit + 10 min).
//
// BL-67: a batch stopped after its session carries the runner's check of each ID against the repo's BUILT.md, in
// brackets before the arrow ("built" is left out when none is, "not built" when every one is):
//   - footykit Batch M: FK-134, FK-135 (guess none, took 17 min) [not built: FK-134; built: FK-135] → stopped: …
// An old file without it is read as before (the page then names no built / not built IDs: never guessed).
// A last line cut to fit ends with "…" (the page says "(cut short)").
//
// BL-75: a batch that stopped on a question, answered while the run was still going, comes back once: its line carries
// "[answered during the run]" before the arrow, whatever became of it (waiting, building, built, stopped …):
//   - gauntlet Batch H: GT-92 (guess 50 min, took 41 min) [answered during the run] → built: 1.9.0
//
// BL-78: a session standing in line for the PC's full check (scripts/full-check.mjs) says so, before the arrow: the whole
// minutes it stood in line before (finished waits), and, while it stands there now, since when and who has the check:
//   - rotationkit Batch A: RK-46 (guess 28 min) [full check: waited 12 min; waiting since 2026-12-23T22:01:00.000Z; gauntlet has it] → building: …
// A finished line keeps "[full check: waited 34 min]" (its "took" leaves that time out). And one header line, while
// somebody's full check runs: who has it and since when, as of the last report:
//   Full check: gauntlet since 2026-12-23T21:11:00.000Z
//
// BL-79: a batch skipped because its repo's folder was not ready (changes not committed, not on main), and built after
// all because the folder was ready when the runner looked again at the end of the run:
//   - gauntlet Batch S: GT-95 (guess 40 min, took 31 min) [skipped at first, folder ready at the end] → built: 1.9.0
//
// BL-80: a batch that stopped with work left on the PC has it under its line: how many commits are not pushed, which of its
// IDs are in BUILT.md there, and the changed files that are not committed (git status lines, 15 at most). Never a commit's
// words: this file is public.
//     not pushed: 2 commits; finished: RK-46
//     changed: M src/App.tsx
//     and 3 more
//
// BL-83: a batch whose items on main, when its session started, were not the ones it had when it was picked for the Run
// list (one was added, built, moved or got stuck since): both sets, right after its minutes. Left out when they are the same:
//   - bettracker Batch Q: BT-278 (guess 57 min) [items now: BT-278, BT-279 · picked as: BT-278] → building: …
//
// BL-84: items of the batch that were not built, with a fixed reason each (blocked: it is stuck; not built: its session
// left it; not in the plan: gone from the backlog). A batch is "built" when at least one item its session was told shipped:
//   - gauntlet Batch H: GT-143 (guess 75 min, took 31 min) [left out: GT-144, blocked] → built: 1.9.0
import { MAX_FILES, safeFile } from './runner-check.mjs'
import { parseRunListLine, runListLine } from './run-list.mjs'

export const RUNNER_STATUS = 'RUNNER_STATUS.md'
export const LINE_STATES = ['waiting', 'building', 'built', 'stopped', 'skipped', 'not reached', 'cut off']
export const RUN_STATES = ['running', 'ended', 'cut off']
/** BL-65: the words a line built again after a cut-off carries (the file, the window, the summary and the page). */
export const CONTINUED = 'continued after a cut-off'
/** BL-75: the words of a batch that came back because its question was answered during the run (the window, the page). */
export const ANSWERED = 'Answered during the run'
const AGAIN_TAG = ` [${ANSWERED.toLowerCase()}]`
/** BL-79: the words of a batch the runner skipped for its folder and came back to (the window, the page). */
export const LATE = 'Skipped at first · folder was ready at the end'
const LATE_TAG = ' [skipped at first, folder ready at the end]'
/** BL-66: how often the runner saves the file while a batch builds. */
export const SAVE_EVERY_MINUTES = 10

/** At most this many characters of a reason (a session's last line) are written; a longer one is cut and ends with "…". */
export const MAX_WHY = 200

/**
 * A reason as it may be written to a public file: one line, nothing that looks like a folder path (C:\…, /home/…,
 * ~/…, \\server\…) and no user folder name, at most 200 characters.
 */
export function scrub(text) {
  const t = String(text ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/(?:[A-Za-z]:|\\\\[^\s\\/]+)[\\/][^\s"'`<>|]*/g, '(a path)')
    .replace(/(?:^|(?<=[\s("'`=]))(?:~|\.{1,2})?[\\/](?:[^\s"'`<>|\\/]+[\\/])+[^\s"'`<>|]*/g, '(a path)')
    .replace(/\s+/g, ' ')
    .trim()
  return t.length > MAX_WHY ? `${t.slice(0, MAX_WHY - 1).trimEnd()}…` : t
}

const IDS = /^[A-Za-z][A-Za-z0-9]*-\d+$/
const idList = (v) => (Array.isArray(v) ? v.map(String).filter((x) => IDS.test(x)) : null)

/** BL-67: " [not built: FK-134; built: FK-135]", or "" when the line carries no check (an old file, or not checked). */
function checkText(l) {
  const not = idList(l.notBuilt)
  const built = idList(l.builtIds)
  if (!not || !built || (!not.length && !built.length)) return ''
  return ` [${[not.length && `not built: ${not.join(', ')}`, built.length && `built: ${built.join(', ')}`].filter(Boolean).join('; ')}]`
}

/** BL-83: the IDs a line's session was told to build: the batch's items when it started, else the ones it was picked with. */
export const toldIds = (l) => (l.nowIds?.length ? l.nowIds : l.entry.ids)
/** BL-83: the same items, in any order? */
export const sameIds = (a, b) => a.length === b.length && a.every((i) => b.includes(i))
/** BL-83: " [items now: BT-278, BT-279 · picked as: BT-278]", or "" when nothing changed since the pick. */
function nowText(l) {
  const now = idList(l.nowIds)
  return now?.length && !sameIds(now, l.entry.ids) ? ` [items now: ${now.join(', ')} · picked as: ${l.entry.ids.join(', ')}]` : ''
}

/** BL-84: why an item of a batch was left out (the file's words). */
export const LEFT_OUT_WHY = ['blocked', 'not built', 'not in the plan']
/** BL-84: "GT-144, blocked; GT-150, not built", or "" when nothing was left out. */
export const leftOutText = (out) => (Array.isArray(out) ? out : []).filter((o) => IDS.test(o.id) && LEFT_OUT_WHY.includes(o.why)).map((o) => `${o.id}, ${o.why}`).join('; ')

/** BL-78: a repo name as it may be written to a public file (anything else: null). */
const repoName = (v) => (/^[A-Za-z0-9._-]{1,100}$/.test(String(v ?? '')) ? String(v) : null)

/** BL-78: " [full check: waited 12 min; waiting since …; gauntlet has it]", or "" when it never stood in line. */
function lineText(l) {
  const since = l.state === 'building' ? iso(l.waitingSince) : null
  const parts = [wholeMin(l.waited) && `waited ${wholeMin(l.waited)} min`, since && `waiting since ${since}`, since && repoName(l.waitingFor) && `${repoName(l.waitingFor)} has it`].filter(Boolean)
  return parts.length ? ` [full check: ${parts.join('; ')}]` : ''
}

const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`

/** BL-80: the lines under a stopped batch that left work on the PC ([] = nothing left). */
function leftLines(l) {
  if ((l.state !== 'stopped' && l.state !== 'built') || !l.left) return [] // BL-84: a batch built in part can leave work too
  const { commits, more } = l.left
  const ids = idList(l.left.ids) ?? []
  const files = l.left.files ?? []
  const rest = files.length > MAX_FILES ? files.length - MAX_FILES : more
  return [
    ...(wholeMin(commits) ? [`  not pushed: ${count(wholeMin(commits), 'commit')}${ids.length ? `; finished: ${ids.join(', ')}` : ''}`] : []),
    ...files.slice(0, MAX_FILES).map((f) => `  changed: ${safeFile(f)}`),
    ...(files.length && wholeMin(rest) ? [`  and ${wholeMin(rest)} more`] : []),
  ]
}

/**
 * BL-80: what a stopped batch left on the PC, in plain words, and the one sentence to paste that finishes it:
 * { short, text, say }; null = nothing left.
 */
export function leftBehind(entry, left) {
  const commits = left?.commits ?? 0
  const files = (left?.files?.length ?? 0) + (left?.more ?? 0)
  if (!commits && !files) return null
  const batch = entry.letter ? `Batch ${entry.letter} (${entry.ids.join(', ')})` : entry.ids.join(', ')
  const ids = commits ? left.ids : []
  const done = ids.join(', ')
  const are = ids.length === 1 ? 'is' : 'are'
  const short = ids.length ? `${done} ${are} committed on this PC but not pushed` : commits ? `${count(commits, 'commit')} on this PC ${commits === 1 ? 'is' : 'are'} not pushed` : `${count(files, 'changed file')} on this PC ${files === 1 ? 'is' : 'are'} not committed`
  const text = [
    ids.length ? `${short} (${count(commits, 'commit')}).` : commits ? `${short}. No item of this batch is finished in ${commits === 1 ? 'it' : 'them'}.` : `${short}.`,
    commits && files ? `${count(files, 'changed file')} ${files === 1 ? 'is' : 'are'} not committed.` : '',
  ].filter(Boolean).join(' ')
  const say = [
    ids.length ? `${done} ${are} committed locally but not pushed.` : `${batch} stopped half way.${commits ? ` ${count(commits, 'commit')} ${commits === 1 ? 'is' : 'are'} not pushed.` : ''}`,
    files ? 'Some changed files are not committed: read them first.' : '',
    ids.length ? 'Run the full check and push.' : 'Finish the batch, run the full check and push.',
  ].filter(Boolean).join(' ')
  return { short, text, say }
}
/** The whole line: "RK-46 is committed on this PC but not pushed (2 commits). To finish: open Claude Code in rotationkit and say '…'" */
export const leftSentence = (entry, left) => {
  const l = leftBehind(entry, left)
  return l ? `${l.text} To finish: open Claude Code in ${entry.repo} and say '${l.say}'` : null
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
    const detail = state === 'building' || state === 'cut off' ? iso(l.detail) : state === 'built' ? (/^\d+\.\d+\.\d+$/.test(String(l.detail ?? '')) ? l.detail : null) : l.detail ? scrub(l.detail) : null
    const cont = l.continued ? ` [${CONTINUED}]` : ''
    return `${runListLine(l.entry)}${minutesText(l)}${nowText(l)}${leftOutText(l.leftOut) && ` [left out: ${leftOutText(l.leftOut)}]`}${cont}${l.again ? AGAIN_TAG : ''}${checkText(l)}${lineText(l)}${l.late ? LATE_TAG : ''} → ${state}${detail ? `: ${detail}` : ''}`
  }
  return `${[
    '# Runner status',
    '',
    'What the build runner on the PC last reported. The runner writes this file (when a run starts, when a batch starts,',
    'every 10 min while a batch builds, when a batch ends, when the run ends); BacklogKit shows it in the Run list box.',
    'Names, IDs, versions and times only.',
    '',
    `Run: ${RUN_STATES.includes(s.state) ? s.state : 'running'}`,
    ...(s.state === 'cut off' ? [`Cut off: ${iso(s.cutOffAt) ?? iso(s.updatedAt) ?? '-'}`] : []),
    `Started: ${iso(s.startedAt) ?? '-'}`,
    `Updated: ${iso(s.updatedAt) ?? '-'}`,
    `Ended: ${iso(s.endedAt) ?? '-'}`,
    `Session time limit: ${Math.max(1, Math.round(Number(s.timeoutMinutes) || 180))} min`,
    ...(s.saveEveryMinutes ? [`Saved every: ${Math.max(1, Math.round(Number(s.saveEveryMinutes)))} min while a batch builds`] : []),
    ...(iso(s.lastSignAt) ? [`Last sign of life: ${iso(s.lastSignAt)}`] : []),
    ...(s.fullCheck && repoName(s.fullCheck.repo) && iso(s.fullCheck.since) ? [`Full check: ${s.fullCheck.repo} since ${iso(s.fullCheck.since)}`] : []),
    '',
    ...s.lines.flatMap((l) => [lineOf(l), ...leftLines(l)]),
  ].join('\n')}\n`
}

/** RUNNER_STATUS.md's text → the status (see runnerStatusText), or null when there is no file or no readable run in it. */
export function parseRunnerStatus(text) {
  if (typeof text !== 'string') return null
  let state = null
  let startedAt = null
  let updatedAt = null
  let endedAt = null
  let cutOffAt = null
  let timeoutMinutes = 180
  let saveEveryMinutes = null
  let lastSignAt = null
  let fullCheck = null
  const lines = []
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim()
    let m
    const last = /^\s/.test(raw) ? lines.at(-1) : null
    if (last) {
      if ((m = /^not pushed: (\d+) commits?(?:; finished: (.+))?$/.exec(line))) last.left = { commits: Number(m[1]), ids: m[2] ? idList(m[2].split(', ')) : [] }
      else if ((m = /^changed: (.+)$/.exec(line))) ((last.left ??= { commits: 0, ids: [] }).files ??= []).push(m[1])
      else if ((m = /^and (\d+) more$/.exec(line)) && last.left) last.left.more = Number(m[1])
      continue
    }
    if ((m = /^Run: (running|ended|cut off)$/.exec(line))) state = m[1]
    else if ((m = /^Cut off: (\S+)$/.exec(line))) cutOffAt = iso(m[1])
    else if ((m = /^Started: (\S+)$/.exec(line))) startedAt = iso(m[1])
    else if ((m = /^Updated: (\S+)$/.exec(line))) updatedAt = iso(m[1])
    else if ((m = /^Ended: (\S+)$/.exec(line))) endedAt = iso(m[1])
    else if ((m = /^Session time limit: (\d+) min$/.exec(line))) timeoutMinutes = Number(m[1])
    else if ((m = /^Saved every: (\d+) min while a batch builds$/.exec(line))) saveEveryMinutes = Number(m[1]) || null
    else if ((m = /^Last sign of life: (\S+)$/.exec(line))) lastSignAt = iso(m[1])
    else if ((m = /^Full check: ([A-Za-z0-9._-]+) since (\S+)$/.exec(line))) fullCheck = iso(m[2]) ? { repo: m[1], since: iso(m[2]) } : null
    else if ((m = /^(- .+?)(?: \(guess (none|\d+ min)(?:, took (\d+) min)?\))?(?: \[items now: (?<now>[^\]·]*) · picked as: [^\]]*\])?(?: \[left out: (?<out>[^\]]*)\])?( \[continued after a cut-off\])?(?<again> \[answered during the run\])?( \[(?:not built|built): [^\]]*\])?(?: \[full check: (?<line>[^\]]*)\])?(?<late> \[skipped at first, folder ready at the end\])? → (?<state>waiting|building|built|stopped|skipped|not reached|cut off)(?:: (?<detail>.*))?$/.exec(line))) {
      const entry = parseRunListLine(m[1])
      if (!entry) continue
      const l = { entry, state: m.groups.state, detail: m.groups.detail?.trim() || null }
      if (m.groups.again) l.again = true
      if (m.groups.late) l.late = true
      const nowIds = m.groups.now && idList(m.groups.now.split(', '))
      if (nowIds?.length) l.nowIds = nowIds
      const out = (m.groups.out ?? '').split('; ').map((x) => x.split(', ')).filter(([id, why]) => IDS.test(id) && LEFT_OUT_WHY.includes(why)).map(([id, why]) => ({ id, why }))
      if (out.length) l.leftOut = out
      if (m[8]) {
        const part = (word) => {
          const p = m[8].slice(2, -1).split('; ').find((x) => x.startsWith(`${word}: `))
          return p ? p.slice(word.length + 2).split(',').map((x) => x.trim()).filter(Boolean) : []
        }
        l.notBuilt = part('not built')
        l.builtIds = part('built')
      }
      if (m[2]) {
        l.guess = m[2] === 'none' ? null : parseInt(m[2], 10)
        l.took = m[3] === undefined ? null : Number(m[3])
      }
      if (m[6]) l.continued = true
      for (const p of m.groups.line?.split('; ') ?? []) {
        let w
        if ((w = /^waited (\d+) min$/.exec(p))) l.waited = Number(w[1])
        else if ((w = /^waiting since (\S+)$/.exec(p)) && iso(w[1])) l.waitingSince = iso(w[1])
        else if ((w = /^(\S+) has it$/.exec(p))) l.waitingFor = w[1]
      }
      lines.push(l)
    }
  }
  if (!state || !startedAt || !updatedAt) return null
  return { state, startedAt, updatedAt, endedAt, timeoutMinutes, lines, ...(saveEveryMinutes ? { saveEveryMinutes } : {}), ...(lastSignAt ? { lastSignAt } : {}), ...(fullCheck ? { fullCheck } : {}), ...(state === 'cut off' ? { cutOffAt: cutOffAt ?? updatedAt } : {}) }
}

/**
 * BL-65: a "running" status whose run is gone (the PC went off, or its window was closed), as the next run saves it
 * before it starts: "cut off" at the time of its last report; its building line "cut off", its waiting lines "not
 * reached". Saved at `now` (so a page holding the old report sees it is newer). Anything not "running" → null.
 */
export function cutOffStatus(s, now = new Date().toISOString()) {
  if (!s || s.state !== 'running') return null
  const { fullCheck: _gone, ...rest } = s // BL-78: nobody can say any more who has the full check
  return {
    ...rest,
    state: 'cut off',
    cutOffAt: s.updatedAt,
    updatedAt: now,
    endedAt: null,
    lines: s.lines.map((l) => (l.state === 'building' ? { ...l, state: 'cut off' } : l.state === 'waiting' ? { ...l, state: 'not reached', detail: null } : l)),
  }
}

/** BL-65: the line a cut-off run was building when it was cut off, or null. */
export const cutOffLine = (s) => (s?.state === 'cut off' ? (s.lines.find((l) => l.state === 'cut off') ?? null) : null)
