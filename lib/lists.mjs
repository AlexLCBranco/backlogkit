// The one parser for the owner's three lists (FEATURE_BACKLOG.md, BUILT.md, IDEAS.md; format: CLAUDE.md, "Feature
// backlog, built list and ideas"). Used by the site's function (api/projects.ts) and by the all-repos generator (BL-2),
// so both read the files the same way. Plain JS so Node runs it as is; types in lists.d.mts.

const ID = /^([A-Z]{1,4}-\d+[a-z]?)\s+[—–-]\s+/
const VERSION = /\bv(\d+\.\d+\.\d+)\b/
const BLOCKED = /^\s*(?:[-*]\s+)?(?:\*\*)?Blocked:/im

const lines = (text) => String(text ?? '').replace(/\r\n?/g, '\n').split('\n')

/** Splits "BL-3 — Title" into its ID and title; no ID → id null. */
export function splitId(text) {
  const m = text.match(ID)
  return m ? { id: m[1], title: text.slice(m[0].length).trim() } : { id: null, title: text.trim() }
}

/**
 * FEATURE_BACKLOG.md → its "## " sections in file order, each with its "### " items (ID, title, full text below the
 * heading, blocked when a line starts with "Blocked:"). Text before the first section is left out (it's the preamble).
 */
export function parseBacklog(text) {
  const sections = []
  let section = null
  let item = null
  const close = () => {
    if (item) {
      item.body = item.body.join('\n').trim()
      item.blocked = BLOCKED.test(item.body)
      item.estimate = parseEstimate(item.body)
      if (item.table) {
        // BL-51: a table row keeps its batch and Blocked note inside the notes cell; its card text is its Feature cell.
        const r = tableNotes(item.body)
        item.body = r.text
        item.batch = r.batch
        item.blockedNote = r.blockedNote
        item.blocked = !!r.blockedNote
        item.short = r.short ?? (item.title || null)
      } else {
        item.short = parseShort(item.body)
        item.batch = parseBatch(item.body)
        item.blockedNote = parseBlocked(item.body)
      }
      item = null
    }
  }
  for (const line of lines(text)) {
    const h2 = line.match(/^##\s+(.+?)\s*$/)
    if (h2 && !line.startsWith('###')) {
      close()
      section = { name: h2[1], kind: sectionKind(h2[1]), items: [] }
      sections.push(section)
      continue
    }
    // BL-48: a table row whose first cell is an ID ("| SC-36 | title | notes |", as selfchat writes its plan) is an item.
    const row = section && !item && tableRow(line) // a table inside a "### " item's spec stays part of that spec
    if (row) {
      close()
      item = { id: row.id, title: row.title, heading: `${row.id} — ${row.title}`, body: [row.notes], blocked: false, table: true }
      section.items.push(item)
      close()
      continue
    }
    const h3 = line.match(/^###\s+(.+?)\s*$/)
    if (h3 && section) {
      close()
      item = { ...splitId(h3[1]), heading: h3[1], body: [], blocked: false }
      section.items.push(item)
      continue
    }
    if (item) item.body.push(line)
  }
  close()
  return sections
}

const ROW_ID = /^(?:\*\*)?([A-Z]{1,4}-\d+[a-z]?)(?:\*\*)?$/

/**
 * BL-48: one Markdown table row → { id, title, notes } when its first cell is an item ID ("| SC-36 | title | notes |";
 * "**SC-36**" too); the header row, the "|---|" row and any other line → null. Cells after the second are the notes.
 */
export function tableRow(line) {
  const m = String(line).match(/^\s*\|(.*)\|\s*$/)
  if (!m) return null
  const cells = m[1].split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, '|').trim())
  const id = cells[0]?.match(ROW_ID)?.[1]
  if (!id) return null
  return { id, title: cells[1] ?? '', notes: cells.slice(2).filter(Boolean).join(' | ') }
}

/** BL-48: a text cut into sentences (each ends at a ".", "!" or "?" that ends a word; "..." does not end one). */
export function sentences(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  return t ? (t.match(/.+?(?:(?<!\.)[.!?]["”’')\]]*(?=\s|$)|$)/g) ?? [t]).map((s) => s.trim()).filter(Boolean) : []
}

// Where a spec says who asked ('Owner, 2026-12-10: "sure".', 'Then: "its laggy".'): the quote, not what changes.
const SAID = /^(?:owner|then|from the owner)\b[^"“]{0,80}["“]/i

// BL-51: a sentence that is only a status stamp ("Approved 2026-12-15.", "Approved.", "Candidate.", a bare date).
const STAMP = /^(?:(?:approved|candidate|next|ready|held|planned|done)\b[ ,:]*)?\(?(?:\d{4}-\d{2}-\d{2})?\)?[.!]?$/i

const TABLE_BATCH = /(?:^|\s)\*\*Batch:\*\*[ \t]*([A-Za-z]{1,2})[ \t]*$/
const TABLE_SHORT = /\*\*In short:\*\*\s*/i
const TABLE_BLOCKED = /^(?:\*\*)?Blocked:(?:\*\*)?\s*/i

/**
 * BL-51: a table row's notes cell → { text: the spec with the batch mark taken out, batch, blockedNote, short }.
 * "**Batch:** A" counts when it ends the cell; a sentence starting with "Blocked:" is the Blocked note (to the end of
 * that sentence); "**In short:** ..." anywhere in the cell gives the sentence after it.
 */
export function tableNotes(notes) {
  let text = String(notes ?? '').trim()
  const bm = text.match(TABLE_BATCH)
  const batch = bm ? bm[1].toUpperCase() : null
  if (bm) text = text.slice(0, bm.index).trim()
  const bs = sentences(text).find((x) => TABLE_BLOCKED.test(x))
  const note = bs ? bs.replace(TABLE_BLOCKED, '').replace(/\*\*$/, '').trim() : null
  const blockedNote = note ? { text: note, date: note.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0] ?? null } : null
  const sm = text.match(TABLE_SHORT)
  const short = sm ? (sentences(text.slice(sm.index + sm[0].length))[0] ?? null) : null
  return { text, batch, blockedNote, short }
}

/**
 * BL-48: a table item's "In short" when it has no "**In short:**" line: the first sentence of its notes, leaving out
 * the sentences that only quote who asked. Only quotes → the first sentence; no notes → null.
 */
export function firstSentence(text) {
  const all = sentences(text).filter((s) => !STAMP.test(s)) // BL-51: never only "Approved 2026-12-15."
  return all.find((s) => !SAID.test(s)) ?? all[0] ?? null
}

/**
 * BL-40: the IDs on the "Dropped: BT-12 (why), BT-19 (why)" line in FEATURE_BACKLOG.md's header (above the first
 * "## "): items the owner dropped on purpose. They are in no list and that is fine. No such line → [].
 */
export function parseDropped(text) {
  const out = []
  for (const line of lines(text)) {
    if (/^##\s/.test(line)) break
    // Also "Dropped, never built, IDs not to be reused: SM-9 (why)", as statmuse-builder already writes it.
    const m = line.match(/^\s*(?:[-*]\s+)?(?:\*\*)?Dropped\b[^:]*:(?:\*\*)?\s*(.*)$/i)
    if (m) out.push(...(m[1].replace(/\([^)]*\)/g, ' ').match(/\b[A-Z]{1,4}-\d+[a-z]?\b/g) ?? []))
  }
  return [...new Set(out)]
}

/**
 * BL-40: the IDs of BUILT.md's lines under "### Internal" (parseBuiltDays leaves those out, but they are in the
 * built list, so their numbers are not "in no list").
 */
export function parseInternalIds(text) {
  const out = []
  let internal = false
  for (const line of lines(text)) {
    if (/^##\s/.test(line)) internal = false
    else if (/^###\s/.test(line)) internal = /^###\s+Internal\b/i.test(line)
    else if (internal && line.startsWith('- ')) {
      const { id } = splitId(line.slice(2).trim())
      if (id) out.push(id)
    }
  }
  return out
}

/**
 * The "**In short:** <sentence>" line (BL-15; format: CLAUDE.md, "backlogkit formats"), only when it is the first
 * non-empty line under the heading. Missing or elsewhere → null.
 */
export function parseShort(body) {
  const first = lines(body).find((l) => l.trim())
  const m = first?.match(/^\s*\*\*In short:\*\*\s*(.*?)\s*$/i)
  return m && m[1] ? m[1] : null
}

const BATCH_LINE = /^\s*(?:[-*]\s+)?\*\*Batch:\*\*[ \t]*([A-Za-z]{1,2})[ \t]*$/m

/**
 * The "**Batch:** <letter>" line (BL-25; format: CLAUDE.md, "Batches"): one Claude Code chat builds one batch. The
 * letter, upper case; no line (or no letter on it) → null.
 */
export function parseBatch(body) {
  const m = String(body ?? '').match(BATCH_LINE)
  return m ? m[1].toUpperCase() : null
}

const BLOCKED_LINE = /^\s*(?:[-*]\s+)?(?:\*\*)?Blocked:(?:\*\*)?\s*(.*?)\s*$/i

/**
 * The Blocked note in an item's lines (BL-16): the line starting with "Blocked:" (plain or bold, optionally after
 * "- ") through the line before the next blank line, the next line starting with "**", the next heading, or the end.
 * BL-42: a blank line ends it, so the spec text under the note is never read as part of the note.
 * → { start, end (exclusive), text: the note's words on one line } or null.
 */
export function blockedSpan(ls, from = 0, to = ls.length) {
  let start = -1
  for (let i = from; i < to; i++) if (BLOCKED_LINE.test(ls[i])) { start = i; break }
  if (start < 0) return null
  let end = start + 1
  while (end < to && ls[end].trim() && !/^\s*\*\*/.test(ls[end]) && !/^#/.test(ls[end])) end++
  const words = [ls[start].match(BLOCKED_LINE)[1], ...ls.slice(start + 1, end).map((l) => l.trim())].filter(Boolean)
  return { start, end, text: words.join(' ').replace(/\*\*$/, '').trim() }
}

// A "?" that ends a word asks something; one inside a web address or code ("/?date=2026-12-08") does not.
const QUESTION_END = /\?[)"'”’\]*]*(?=\s|$)/g

/**
 * BL-42: the questions in a Blocked note, word for word, in order. The note is cut after every "?" that ends a word,
 * so no word is left out: what stands before a question is part of it, and words after the last "?" stay with the last
 * question. A note that asks nothing → [].
 */
export function noteQuestions(note) {
  const text = String(note ?? '').replace(/\s+/g, ' ').trim()
  const out = []
  let from = 0
  for (const m of text.matchAll(QUESTION_END)) {
    out.push(text.slice(from, m.index + m[0].length).trim())
    from = m.index + m[0].length
  }
  const rest = text.slice(from).trim()
  if (out.length && rest) out[out.length - 1] += ` ${rest}`
  return out
}

/** An item's Blocked note → { text, date (the first YYYY-MM-DD in it, or null) }; none → null. */
export function parseBlocked(body) {
  const s = blockedSpan(lines(body))
  if (!s) return null
  return { text: s.text, date: s.text.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0] ?? null }
}

/**
 * "Ready", "Held (needs the owner's go ...)" → ready / held; anything else → other. BL-48: selfchat's "Next" and
 * "Approved" are its planned work (ready); its "Candidate" items wait for the owner's approval (held).
 */
export function sectionKind(name) {
  if (/^(?:ready|next|approved)\b/i.test(name)) return 'ready'
  if (/^(?:held|candidates?)\b/i.test(name)) return 'held'
  return 'other'
}

/**
 * BUILT.md → days newest first, each with its items in file order. "### Internal" subsections are left out (as in
 * ALL_BUILT.md). An item is a "- " line; indented lines below it are its detail.
 */
export function parseBuiltDays(text) {
  const byDate = new Map()
  let date = null
  let internal = false
  let item = null
  for (const line of lines(text)) {
    const day = line.match(/^##\s+(\d{4}-\d{2}-\d{2})/)
    if (day && !line.startsWith('###')) {
      date = day[1]
      internal = false
      item = null
      if (!byDate.has(date)) byDate.set(date, [])
      continue
    }
    if (/^###\s/.test(line)) {
      internal = /^###\s+Internal\b/i.test(line)
      item = null
      continue
    }
    if (!date || internal) continue
    if (line.startsWith('- ')) {
      const text = line.slice(2).trim()
      const took = parseTook(text)
      const head = splitId(text)
      item = { ...head, title: took ? head.title.replace(TOOK, '').trim() : head.title, text, detail: '', markdown: line.trimEnd(), version: text.match(VERSION)?.[1] ?? null, took }
      byDate.get(date).push(item)
    } else if (/^\s+\S/.test(line) && item) {
      item.detail = item.detail ? `${item.detail} ${line.trim()}` : line.trim()
      item.markdown += `\n${line.trimEnd()}`
    } else if (!line.trim()) {
      item = null
    }
  }
  return [...byDate.entries()]
    .filter(([, items]) => items.length)
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([date, items]) => ({ date, items }))
}

/** gauntlet's old shape ({ date: ["item text + detail", ...] }), kept for the all-repos generator. */
export function parseBuilt(text) {
  const out = {}
  for (const { date, items } of parseBuiltDays(text)) out[date] = items.map((i) => (i.detail ? `${i.text} ${i.detail}` : i.text))
  return out
}

/** The reasons an idea isn't planned (BL-17; format: CLAUDE.md, "backlogkit formats"). */
export const WHY = ['waiting', 'paywall', 'decision', 'too-big', 'later', 'never']
const WHY_TAG = /\s*\[why:\s*([^\]]*?)\s*\]\s*$/i
const END_NOTE = /\s*\(([^()]*)\)\s*$/

/**
 * One idea's words → { text, note, why, badWhy }: the reason tag at the very end ("[why: later]") is taken off into
 * why (an unknown value: why null, badWhy the value); then a parenthesised note at the very end ("(2026-11-02)",
 * "(PLAN.md \"Later list\")") into note.
 */
export function splitIdea(title) {
  let text = String(title ?? '').trim()
  let why = null
  let badWhy = null
  const tag = text.match(WHY_TAG)
  if (tag) {
    text = text.slice(0, tag.index).trim()
    const v = tag[1].toLowerCase()
    if (WHY.includes(v)) why = v
    else badWhy = tag[1]
  }
  let note = null
  const n = text.match(END_NOTE)
  if (n && n.index > 0) {
    note = n[1].trim()
    text = text.slice(0, n.index).trim()
  }
  return { text, note, why, badWhy }
}

/**
 * IDEAS.md → its "- " items (indented lines continue the one above). title is the idea's full words as in the file
 * (copy and moves use it); text, note, why and badWhy are what the site shows (splitIdea).
 */
export function parseIdeas(text) {
  const ideas = []
  let idea = null
  const done = () => idea && Object.assign(idea, splitIdea(idea.title))
  for (const line of lines(text)) {
    if (line.startsWith('- ')) {
      done()
      idea = { ...splitId(line.slice(2).trim()) }
      ideas.push(idea)
    } else if (/^\s+\S/.test(line) && idea) {
      idea.title = `${idea.title} ${line.trim()}`
    } else {
      done()
      idea = null
    }
  }
  done()
  return ideas
}

// Time estimates and measured times (BL-8). Durations are minutes: "~12 min", "~10–20 min", "0.5 min".
const DURATION = /^~?\s*(\d+(?:\.\d+)?)(?:\s*[–-]\s*~?\s*(\d+(?:\.\d+)?))?\s*min(?:utes?)?$/i
const ESTIMATE = /^\s*(?:[-*]\s+)?\*\*Estimate:\*\*\s*(.*?)\s*$/im
const TOOK = /\s*\(took\s+([^)]*)\)/i
const SUITE_RECORD = /^Suite time:\s*(.*?)\s*$/im

/** "~10–20 min" → { min: 10, max: 20 }; "~5 min" → { min: 5, max: 5 }; anything else → null. */
export function parseDuration(text) {
  const m = String(text ?? '').trim().match(DURATION)
  if (!m) return null
  const min = Number(m[1])
  const max = m[2] === undefined ? min : Number(m[2])
  return max < min ? null : { min, max }
}

/** "build ~N min · suite ~M min" (also "," or ";" between) → { build, suite }, each a duration or null. */
function namedDurations(text, names) {
  const out = Object.fromEntries(names.map((n) => [n, null]))
  for (const part of String(text).split(/\s*[·,;]\s*/)) {
    const m = part.match(/^(\w+)\s+(.+)$/)
    if (m && names.includes(m[1].toLowerCase())) out[m[1].toLowerCase()] = parseDuration(m[2])
  }
  return out
}

/**
 * A planned item's "**Estimate:** build ~N min · suite ~M min" line → { raw, build, suite, ok }; no line → null. A line
 * that can't be read keeps its raw text with ok false (shown as unreadable, left out of totals).
 */
export function parseEstimate(body) {
  const m = String(body ?? '').match(ESTIMATE)
  if (!m) return null
  const { build, suite } = namedDurations(m[1], ['build', 'suite'])
  return { raw: m[1], build, suite, ok: !!build && !!suite }
}

/** A built line's measured "(took N min, suite M min)" → { raw, build, suite, ok }; none → null. */
export function parseTook(text) {
  const m = String(text ?? '').match(TOOK)
  if (!m) return null
  const [first = '', ...rest] = m[1].split(/\s*[·,;]\s*/)
  const build = parseDuration(first)
  const { suite } = namedDurations(rest.join(' · '), ['suite'])
  return { raw: m[1], build, suite, ok: !!build }
}

/**
 * BUILT.md header's measured suite times: "Suite time: last ~N min (YYYY-MM-DD) · longest ~M min (YYYY-MM-DD)" →
 * { raw, last, longest } with each { minutes, date } or null; no line (before the first day) → null.
 */
export function parseSuiteRecord(text) {
  const header = String(text ?? '').replace(/\r\n?/g, '\n').split(/^## /m)[0]
  const m = header.match(SUITE_RECORD)
  if (!m) return null
  const one = (name) => {
    const x = m[1].match(new RegExp(`\\b${name}\\s+(~?\\s*\\d+(?:\\.\\d+)?\\s*min(?:utes?)?)(?:\\s*\\((\\d{4}-\\d{2}-\\d{2})\\))?`, 'i'))
    const d = x && parseDuration(x[1])
    return d ? { minutes: d.min, date: x[2] ?? null } : null
  }
  return { raw: m[1], last: one('last'), longest: one('longest') }
}

/** Adds up the readable estimates of planned items: { build, suite, estimated, total } (build/suite null when none). */
export function estimateTotal(items) {
  const ok = items.filter((i) => i.estimate?.ok)
  const sum = (k) => (ok.length ? ok.reduce((a, i) => ({ min: a.min + i.estimate[k].min, max: a.max + i.estimate[k].max }), { min: 0, max: 0 }) : null)
  return { build: sum('build'), suite: sum('suite'), estimated: ok.length, total: items.length }
}

/** { min: 10, max: 20 } → "~10–20 min"; equal ends → "~10 min". */
export function formatDuration(d) {
  if (!d) return null
  const n = (x) => String(Math.round(x * 10) / 10)
  return d.min === d.max ? `~${n(d.min)} min` : `~${n(d.min)}–${n(d.max)} min`
}

/** UNASSIGNED_IDEAS.md (this repo; BL-7): ideas that belong to no repo yet, same "- U-n — idea (date)" lines as IDEAS.md.
 *  A missing file (null) has none. */
export function parseUnassignedIdeas(text) {
  return text === null || text === undefined ? [] : parseIdeas(text)
}

/** One idea as its Markdown line, as in IDEAS.md. */
export function ideaMarkdown(idea) {
  return `- ${idea.id ? `${idea.id} — ` : ''}${idea.title}`
}

/**
 * Newest version named in BUILT.md ("v1.2.3" anywhere in an item), and the date of the newest built item. A BUILT.md
 * that says "No version numbers here" (gauntlet) has none: its older lines name other repos' versions.
 */
export function builtSummary(days, text = '') {
  let latestVersion = null
  if (/No version numbers here/i.test(text)) return { latestVersion, latestBuiltDate: days[0]?.date ?? null }
  for (const { items } of days) {
    for (const i of items) if (!latestVersion && i.version) latestVersion = i.version
    if (latestVersion) break
  }
  return { latestVersion, latestBuiltDate: days[0]?.date ?? null }
}

/** Counts for a card: planned (Ready / Held), blocked, ideas. */
export function counts(sections, ideas) {
  const all = sections.filter((s) => s.kind !== 'other').flatMap((s) => s.items) // other sections (a spec's notes) are not planned items
  const of = (kind) => sections.filter((s) => s.kind === kind).reduce((n, s) => n + s.items.length, 0)
  return { ready: of('ready'), held: of('held'), planned: all.length, blocked: all.filter((i) => i.blocked).length, ideas: ideas.length }
}

/** One planned item as Markdown: its heading line and full spec text, as in the repo's FEATURE_BACKLOG.md. */
export function itemMarkdown(item, level = 3) {
  const heading = item.heading ?? (item.id ? `${item.id} — ${item.title}` : item.title)
  return `${'#'.repeat(level)} ${heading}${item.body ? `\n${item.body}` : ''}`
}

/** The whole planned list (its Ready and Held sections, with their "## " headings) as Markdown. */
export function backlogMarkdown(sections) {
  const out = []
  for (const s of sections.filter((x) => x.kind !== 'other' && x.items.length)) {
    out.push(`## ${s.name}`, '')
    for (const i of s.items) out.push(itemMarkdown(i), '')
  }
  return out.length ? out.join('\n').trimEnd() + '\n' : ''
}

// ---- BL-30: REPORTS.md, Claude Code's end-of-run reports (newest first) ----

const REPORT_HEAD = /^##\s+(\d{4}-\d{2}-\d{2})\s*(?:[—–-]\s*)?(.*?)\s*$/
const REPORT_ID = /\b[A-Z]{1,4}-\d+[a-z]?\b/g
/** Markdown marks taken out so the text reads plainly: bold, code ticks, a list dash at the start. */
export const plainReportLine = (l) => l.replace(/\*\*/g, '').replace(/`/g, '')
const firstLine = (body) => {
  // Lines; a list item's wrapped (indented) lines are joined onto it.
  const ls = []
  for (const raw of body.split('\n')) {
    if (!raw.trim()) continue
    const l = plainReportLine(raw).replace(/^\s*[-*]\s+/, '').trim()
    if (ls.length && /^\s+\S/.test(raw) && !/^\s*[-*]\s/.test(raw)) ls[ls.length - 1] += ` ${l}`
    else ls.push(l)
  }
  if (!ls.length) return null
  // A bare label ("Built", "Built:") says nothing alone: the next line goes with it.
  if (/^[\p{L} ]{1,20}:?$/u.test(ls[0]) && ls.length > 1) return `${ls[0].replace(/:$/, '')}: ${ls[1]}`
  return ls[0]
}

/**
 * REPORTS.md → its reports in file order (newest first): each "## <date> — <heading>" with { date, heading, batch (the
 * letter when the heading says "Batch X:", else null), ids (the item IDs in the heading), first (the first line of the
 * text, plain), text (everything under the heading, as written) }. Headings without a date are not reports.
 */
export const parseReports = (text) => datedReports(text).map(({ line: _, ...r }) => r)

/** The same reports, each with the line of the file its heading is on (1 = the first line; BL-87 asks when it was saved). */
export function datedReports(text) {
  const out = []
  let at = 0
  let cur = null
  const close = () => {
    if (!cur) return
    const body = cur.lines.join('\n').replace(/^\n+|\s+$/g, '')
    out.push({ date: cur.date, heading: cur.heading, batch: cur.batch, ids: cur.ids, first: firstLine(body), text: body, line: cur.line })
    cur = null
  }
  for (const line of lines(text)) {
    at++
    if (/^##\s/.test(line) && !line.startsWith('###')) {
      close()
      const m = line.match(REPORT_HEAD)
      if (!m) continue
      const heading = m[2]
      cur = { date: m[1], heading, batch: heading.match(/\bBatch\s+([A-Z])\b/)?.[1] ?? null, ids: [...new Set(heading.match(REPORT_ID) ?? [])], lines: [], line: at }
      continue
    }
    if (/^#\s/.test(line)) {
      close()
      continue
    }
    if (cur) cur.lines.push(line)
  }
  close()
  return out
}
