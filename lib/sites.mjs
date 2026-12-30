// BL-60: SITES.md, at the top of a repo: its two sites, the owner's own ("Private") and the one for everyone
// ("Public"), and what only one of them has. Format (same in every repo; rotationkit RK-40 wrote the first):
//   line 1  Private: <url or "not live yet">
//   line 2  Public: <url or "not live yet">
//   then "## Only on the private site" and "## Only on the public site", each a list of "- " lines ("- nothing" = none),
//   and (BL-82) "## Different on each site", the same kind of list; a file without that one is fine.
// BL-88: a line may end with its id, "- Live scores [id: slate-live]": the id's first word is the part of the site the page
// puts the line under ("Slate"). It is cut from the line and kept in `ids` (line → id).
// Blank lines between the parts are fine. Anything else is not guessed at: the file is "could not be read: line N".
// Never throws.
export const SITES = 'SITES.md'

const NOT_LIVE = /^["“]?not live yet["”]?$/i
const URL = /^https?:\/\/\S+$/i
const ID_TAG = /\s*\[id:\s*([a-z0-9]+(?:-[a-z0-9]+)*)\s*\]$/i
const HEADINGS = { 'only on the private site': 'privateOnly', 'only on the public site': 'publicOnly', 'different on each site': 'different' }

/** "<url>" → the url; "not live yet" → null; anything else → undefined (a broken line). */
function site(value) {
  const v = value.trim().replace(/^<(.*)>$/, '$1')
  if (NOT_LIVE.test(v)) return null
  return URL.test(v) ? v : undefined
}

/**
 * SITES.md's text → { private, public (url, or null = not live yet), privateOnly, publicOnly (the lines; "- nothing"
 * → []), different (the same; null = the file has no such heading), ids, error: null } or, for a file that does not follow the format, { error: { line, why } }. No text → null.
 */
export function parseSites(text) {
  if (text === null || text === undefined) return null
  const lines = String(text).replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n')
  const fail = (n, why) => ({ error: { line: n, why } })
  const out = { private: null, public: null, privateOnly: [], publicOnly: [], different: null, ids: {}, error: null }
  for (const [n, name, key] of [[0, 'Private', 'private'], [1, 'Public', 'public']]) {
    const m = (lines[n] ?? '').match(new RegExp(`^\\s*${name}:\\s*(.*)$`, 'i'))
    if (!m) return fail(n + 1, `line ${n + 1} must start with "${name}:"`)
    const url = site(m[1])
    if (url === undefined) return fail(n + 1, `"${m[1].trim()}" is not a link or "not live yet"`)
    out[key] = url
  }
  let list = null
  const seen = new Set()
  for (let i = 2; i < lines.length; i++) {
    const l = lines[i].trim()
    if (!l) continue
    const h = l.match(/^##\s+(.*?)\s*$/)
    if (h) {
      list = HEADINGS[h[1].toLowerCase()]
      if (!list) return fail(i + 1, `"${l}" is not one of the three headings`)
      if (seen.has(list)) return fail(i + 1, `"${l}" is there twice`)
      seen.add(list)
      out[list] = []
      continue
    }
    const b = l.match(/^[-*]\s+(.*)$/)
    if (!b || !list) return fail(i + 1, list ? 'only "- " lines go under a heading' : 'a "## Only on the …" heading must come first')
    const tag = b[1].trim().match(ID_TAG)
    const text = b[1].trim().replace(ID_TAG, '')
    if (/^nothing\.?$/i.test(text)) continue
    out[list].push(text)
    if (tag) out.ids[text] = tag[1].toLowerCase()
  }
  for (const [key, heading] of [['privateOnly', 'Only on the private site'], ['publicOnly', 'Only on the public site']])
    if (!seen.has(key)) return fail(lines.length + (lines[lines.length - 1] === '' ? 0 : 1), `the "## ${heading}" heading is missing`)
  return out
}

const SITES_LINE = /^\s*(?:[-*]\s+)?\*\*Sites:\*\*[ \t]*(.*?)[ \t]*$/im

/**
 * A spec's "**Sites:** both | private only | public only" line → 'both' | 'private' | 'public'; a line with any other
 * words → 'bad'; no line → null.
 */
export function parseSitesLine(body) {
  const m = String(body ?? '').match(SITES_LINE)
  if (!m) return null
  const v = m[1].toLowerCase().replace(/[.*]/g, '').trim()
  if (v === 'both') return 'both'
  if (v === 'private only' || v === 'private') return 'private'
  if (v === 'public only' || v === 'public') return 'public'
  return 'bad'
}
