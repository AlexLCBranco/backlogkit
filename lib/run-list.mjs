// BL-55: RUN_LIST.md, in this repo on the runner-state branch (BL-71): the batches the build runner builds, in that order, picked on the site
// ("Will be built next" → Run list). One line per batch, readable by a person:
//   - gauntlet Batch N: GT-60, GT-61      a lettered batch, with the IDs it had when it was put on the list
//   - boardkit BD-9                       an item that is in no batch: one chat builds it by itself
// Every other line (the heading, the explaining text) is ignored. The site writes it (api/move.ts, "run-list"); the
// runner (scripts/build-runner.ts) only reads it. Never throws.
export const RUN_LIST = 'RUN_LIST.md'

/** At most this many lines are kept (the site refuses more). */
export const RUN_LIST_MAX = 100

const ID = '[A-Z][A-Z0-9]*-\\d+'
const LINE = new RegExp(`^- ([A-Za-z0-9._-]{1,100}) (?:Batch ([A-Z]{1,3}): (${ID}(?:, ${ID})*)|(${ID}))$`)

/** One entry → its line. */
export function runListLine(e) {
  return e.letter ? `- ${e.repo} Batch ${e.letter}: ${e.ids.join(', ')}` : `- ${e.repo} ${e.ids[0]}`
}

/** One line → an entry ({ repo, letter, ids }), or null when it is not an entry line. */
export function parseRunListLine(line) {
  const m = LINE.exec(String(line).trim())
  if (!m) return null
  return m[2] ? { repo: m[1], letter: m[2], ids: m[3].split(', ') } : { repo: m[1], letter: null, ids: [m[4]] }
}

/** An entry's identity: one repo's batch letter, or its no-letter item's ID. */
export const runEntryKey = (e) => `${e.repo.toLowerCase()}:${e.letter ? `batch:${e.letter}` : `item:${e.ids[0]}`}`

/**
 * RUN_LIST.md's text → { entries, bad }. bad = lines that start like an entry ("- ") but can't be read. An entry that
 * is on the list twice is kept once (the first).
 */
export function parseRunList(text) {
  const entries = []
  const bad = []
  const seen = new Set()
  for (const raw of String(text ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim()
    if (!line.startsWith('- ')) continue
    const e = parseRunListLine(line)
    if (!e) {
      bad.push(line)
      continue
    }
    const k = runEntryKey(e)
    if (seen.has(k)) continue
    seen.add(k)
    entries.push(e)
  }
  return { entries, bad }
}

/** The whole file for these entries. */
export function runListText(entries) {
  const head = [
    '# Run list',
    '',
    'The batches the build runner builds, top to bottom, one new Claude Code session each.',
    'Picked in BacklogKit ("Will be built next" → Run list). The site writes this file; the runner only reads it.',
    '',
  ]
  return `${[...head, ...(entries.length ? entries.map(runListLine) : ['Nothing picked.'])].join('\n')}\n`
}
