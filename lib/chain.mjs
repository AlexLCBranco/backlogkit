// BL-87: a chain is one chat that builds a repo's batches one after another (BL-86). It writes two lines in that repo's
// REPORTS.md: "## <date> — Chain started: Batch A, Batch Q, BD-9" and "## <date> — Chain ended: built A, Q · stopped at
// BD-9: <why>" (or "built all 3"). Between them each batch leaves its own report. This reads the newest chain from the
// file. Never throws; words it can't read are left out, never guessed.
import { datedReports } from './lists.mjs'

const START = /^Chain started:\s*(.+)$/i
const END = /^Chain ended:\s*(.+)$/i
export const isChainLine = (heading) => START.test(heading) || END.test(heading)

/** "Batch A" or "A" → "A"; "BD-9" → "BD-9"; else null. */
const nameOf = (text) => /^(?:Batch\s+)?([A-Z]{1,3}|[A-Z]{1,4}-\d+[a-z]?)$/.exec(text.trim())?.[1] ?? null
const namesOf = (text) => text.split(',').map(nameOf).filter(Boolean)

/** "built A, Q · stopped at R: why" → { all, built: ['A', 'Q'], stopped: { name, why } | null } */
function readEnd(text) {
  const stop = /(?:^|·|;)\s*stopped at\s+(?:Batch\s+)?([A-Z0-9-]+[a-z]?)\s*(?::\s*(.*))?$/i.exec(text)
  const head = (stop ? text.slice(0, stop.index) : text).trim()
  return {
    all: !stop && /^built all\b/i.test(head),
    built: namesOf(head.replace(/^built\s+/i, '')),
    stopped: stop ? { name: stop[1], why: stop[2]?.trim() || null } : null,
  }
}

/** The report (as parseReports gives it) that belongs to a batch's letter, or to an item with no batch. */
const isReportOf = (r, name) => !isChainLine(r.heading) && (/-/.test(name) ? r.batch === null && r.ids.includes(name) : r.batch === name)

/**
 * REPORTS.md → its newest chain, or null. `timeOf(line)` → when that line of the file was saved (ISO), or null.
 * { startedOn, startedAt, endedOn, endedAt, lastOn, lastAt, batches: [{ name, state, why, at, report }] }, states:
 * built; stopped (why); next (the first one with no report, while the chain has no end line); waiting; not reached (it ended first).
 */
export function parseChain(text, timeOf = () => null) {
  const all = datedReports(text)
  const s = all.findIndex((r) => START.test(r.heading))
  if (s < 0) return null
  const start = all[s]
  const names = [...new Set(namesOf(START.exec(start.heading)[1]))]
  if (!names.length) return null
  const above = all.slice(0, s).reverse() // oldest first
  const endAt = above.findIndex((r) => END.test(r.heading))
  const endLine = endAt < 0 ? null : above[endAt]
  const end = endLine && readEnd(END.exec(endLine.heading)[1])
  const news = [start, ...(endLine ? above.slice(0, endAt + 1) : above).filter((r) => isChainLine(r.heading) || names.some((n) => isReportOf(r, n)))]
  let next = !end
  const batches = names.map((name) => {
    const mine = (list) => list.find((r) => isReportOf(r, name)) ?? null
    const inChain = mine(endLine ? above.slice(0, endAt) : above)
    // a batch that was left when the chain ended, and has a report since: another chat built it
    const later = endLine ? mine(above.slice(endAt + 1)) : null
    const told = end && (end.all || end.built.includes(name))
    const stopped = end?.stopped?.name === name
    const state = told || later || (inChain && !stopped) ? 'built' : stopped ? 'stopped' : next ? 'next' : end ? 'not reached' : 'waiting'
    if (state === 'next') next = false
    const r = told || !later ? inChain : later
    return { name, state, why: state === 'stopped' ? end.stopped.why : null, at: r ? timeOf(r.line) : null, report: r ? { date: r.date, heading: r.heading, text: r.text } : null }
  })
  const last = news.at(-1)
  return { startedOn: start.date, startedAt: timeOf(start.line), endedOn: endLine?.date ?? null, endedAt: endLine ? timeOf(endLine.line) : null, lastOn: last.date, lastAt: timeOf(last.line), batches }
}
