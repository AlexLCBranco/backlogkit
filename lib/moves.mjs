// One-click moves (BL-11), as pure text edits of the owner's list files (format: CLAUDE.md, "Feature backlog, built
// list and ideas"). The function api/move.ts reads the files from GitHub, calls these, and commits the result.
//   ideaToHeld: cut an idea from IDEAS.md / UNASSIGNED_IDEAS.md, add it at the bottom of "## Held" with the repo's next
//               free ID and a "From I-n" line.
//   heldToReady: move a "## Held" item to the bottom of "## Ready".
// Never anything into Built. Every refusal throws a MoveError with a plain reason (nothing is written then).

import { blockedSpan, noteQuestions, parseBatch } from './lists.mjs'

export class MoveError extends Error {}

const lines = (text) => String(text ?? '').replace(/\r\n?/g, '\n').split('\n')
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export const ID_RE = /^[A-Z]{1,4}-\d+[a-z]?$/
const IDEA_PREFIXES = new Set(['I', 'U'])

/**
 * BL-48: an item written as a table row ("| SC-36 | title | notes |", as selfchat writes its plan) is read, never
 * edited: that repo keeps its own format. Refuses with a plain reason when `id` is one.
 */
export function refuseTableRow(bl, id) {
  const row = new RegExp(`^\\s*\\|\\s*(?:\\*\\*)?${esc(id)}(?:\\*\\*)?\\s*\\|`)
  if (bl.some((l) => row.test(l)))
    throw new MoveError(`${id} is a row in a table in that repo's FEATURE_BACKLOG.md. BacklogKit only reads tables and never changes them, so change ${id} in that repo itself.`)
}

/** The repo's item ID prefix ("BL"): the one its backlog headings and built lines use most. None found → null. */
export function idPrefix(backlog, built) {
  const n = new Map()
  const add = (p) => !IDEA_PREFIXES.has(p) && n.set(p, (n.get(p) ?? 0) + 1)
  for (const l of lines(backlog)) {
    const m = l.match(/^###\s+([A-Z]{1,4})-\d+[a-z]?\s+[—–-]\s/) ?? l.match(/^\s*\|\s*(?:\*\*)?([A-Z]{1,4})-\d+[a-z]?(?:\*\*)?\s*\|/) // BL-48: table rows too
    if (m) add(m[1])
  }
  for (const l of lines(built)) {
    const m = l.match(/^-\s+([A-Z]{1,4})-\d+[a-z]?\s+[—–-]\s/)
    if (m) add(m[1])
  }
  let best = null
  for (const [p, c] of n) if (!best || c > n.get(best)) best = p
  return best
}

/** Next free ID: one more than the highest "<prefix>-n" anywhere in the backlog or built list (IDs are never reused). */
export function nextId(prefix, ...texts) {
  let max = 0
  const re = new RegExp(`\\b${esc(prefix)}-(\\d+)`, 'g')
  for (const t of texts) for (const m of String(t ?? '').matchAll(re)) max = Math.max(max, Number(m[1]))
  return `${prefix}-${max + 1}`
}

/** "## " sections as line ranges: { name, start (heading line), end (exclusive) }. */
function sections(ls) {
  const out = []
  ls.forEach((l, i) => {
    if (/^##\s/.test(l) && !l.startsWith('###')) {
      if (out.length) out[out.length - 1].end = i
      out.push({ name: l.replace(/^##\s+/, '').trim(), start: i, end: ls.length })
    }
  })
  return out
}
const findSection = (ls, word) => sections(ls).find((s) => new RegExp(`^${word}\\b`, 'i').test(s.name)) ?? null

/** Inserts `block` (lines) at the bottom of a section: after its last non-blank line, one blank line before and after. */
function appendToSection(ls, sec, block) {
  let at = sec.end
  while (at > sec.start + 1 && !ls[at - 1].trim()) at--
  const after = sec.end < ls.length ? [''] : []
  const out = [...ls.slice(0, at), '', ...block, ...after, ...ls.slice(sec.end)]
  return out
}
/** Lines back to text, in the file's own line endings, ending in exactly one newline. */
const join = (ls, like) => {
  const nl = /\r\n/.test(String(like ?? '')) ? '\r\n' : '\n'
  return ls.join('\n').replace(/\n*$/, '\n').replace(/\n/g, nl)
}

/** The idea line ("- I-3 — text (date)") and its indented continuation lines: { start, end, text }. */
function findIdea(ls, id) {
  const head = new RegExp(`^-\\s+${esc(id)}\\s+[—–-]\\s+(.*)$`)
  const start = ls.findIndex((l) => head.test(l))
  if (start < 0) return null
  let end = start + 1
  while (end < ls.length && /^\s+\S/.test(ls[end])) end++
  const text = [ls[start].match(head)[1], ...ls.slice(start + 1, end).map((l) => l.trim())].join(' ').trim()
  return { start, end, text }
}

/** `ideasText` without idea `ideaId` (its line and continuation lines). → { ideas, text } (text: the idea's own words). */
export function cutIdea(ideasText, ideaId) {
  if (!ID_RE.test(ideaId)) throw new MoveError(`"${ideaId}" is not an idea ID`)
  const il = lines(ideasText)
  const idea = findIdea(il, ideaId)
  if (!idea) throw new MoveError(`${ideaId} is not in the ideas file (moved already?)`)
  return { ideas: join([...il.slice(0, idea.start), ...il.slice(idea.end)], ideasText), text: idea.text }
}

/**
 * Cut idea `ideaId` from `ideasText` and add it at the bottom of `backlog`'s "## Held" (made at the end when there is
 * none) as "### <next ID> — <idea>" with a "From I-n (date)" line. → { ideas, backlog, id, title }.
 */
export function ideaToHeld({ ideasText, ideaId, backlog, built }) {
  if (backlog === null || backlog === undefined) throw new MoveError('That repo has no FEATURE_BACKLOG.md')
  if (lines(backlog).some((l) => /^\s*\|\s*(?:\*\*)?[A-Z]{1,4}-\d+[a-z]?(?:\*\*)?\s*\|/.test(l))) // BL-48
    throw new MoveError("That repo writes its plan as a table, which BacklogKit only reads and never changes. Plan this idea in that repo itself.")
  const { ideas, text } = cutIdea(ideasText, ideaId)
  const idea = { text: text.replace(/\s*\[why:[^\]]*\]\s*$/i, '') } // the reason it wasn't planned no longer applies
  const prefix = idPrefix(backlog, built)
  if (!prefix) throw new MoveError("That repo's FEATURE_BACKLOG.md and BUILT.md name no item IDs, so its ID prefix is unknown")
  const id = nextId(prefix, backlog, built)
  const date = idea.text.match(/\s*\((\d{4}-\d{2}-\d{2})\)\s*$/)
  const title = date ? idea.text.slice(0, date.index).trim() : idea.text
  const block = [`### ${id} — ${title}`, `From ${ideaId}${date ? ` (${date[1]})` : ''}`]

  let bl = lines(backlog)
  let held = findSection(bl, 'held')
  if (!held) {
    bl = [...bl.slice(0, bl.length - (bl.at(-1) === '' ? 1 : 0)), '', '## Held']
    held = findSection(bl, 'held')
  }
  bl = appendToSection(bl, held, block)
  return { ideas, backlog: join(bl, backlog), id, title }
}

/** Move item `id` from "## Held" to the bottom of "## Ready" (its heading and spec text unchanged). → { backlog, title }. */
export function heldToReady({ backlog, id }) {
  if (!ID_RE.test(id)) throw new MoveError(`"${id}" is not an item ID`)
  if (backlog === null || backlog === undefined) throw new MoveError('That repo has no FEATURE_BACKLOG.md')
  const bl = lines(backlog)
  const held = findSection(bl, 'held')
  const ready = findSection(bl, 'ready')
  refuseTableRow(bl, id)
  if (!held) throw new MoveError('FEATURE_BACKLOG.md has no "## Held" section')
  if (!ready) throw new MoveError('FEATURE_BACKLOG.md has no "## Ready" section')
  const head = new RegExp(`^###\\s+${esc(id)}\\s+[—–-]\\s+(.*)$`)
  const start = bl.findIndex((l, i) => i > held.start && i < held.end && head.test(l))
  if (start < 0) throw new MoveError(`${id} is not under Held (moved already?)`)
  let end = start + 1
  while (end < held.end && !/^###?\s/.test(bl[end])) end++
  const block = bl.slice(start, end)
  while (block.length && !block.at(-1).trim()) block.pop()
  const title = bl[start].match(head)[1].trim()
  const without = [...bl.slice(0, start), ...bl.slice(end)]
  return { backlog: join(appendToSection(without, findSection(without, 'ready'), block), backlog), title }
}

/** The message the site shows when an item's Blocked note is gone (answered elsewhere, or never there). */
export const ALREADY_ANSWERED = 'Already answered — reload'

/** The message when the question the owner answered is not in the Blocked note any more. */
export const QUESTION_CHANGED = 'That question changed — reload'

/**
 * BL-16: replace item `id`'s Blocked note with one line "**Answered (date):** <the note> → <answer>". The answer is
 * put on one line. → { backlog, question, left }. No such item, or no Blocked note → MoveError.
 * BL-42: with `question` (one of the note's questions, word for word) only that question is answered: it is cut from
 * the Blocked line and its "**Answered**" line goes right under it. The last question takes the Blocked line away.
 * `left` is how many questions are still open.
 */
export function answerBlocked({ backlog, id, answer, date, question }) {
  if (!ID_RE.test(id)) throw new MoveError(`"${id}" is not an item ID`)
  if (backlog === null || backlog === undefined) throw new MoveError('That repo has no FEATURE_BACKLOG.md')
  const text = String(answer ?? '').replace(/\s+/g, ' ').trim()
  if (!text) throw new MoveError('Type an answer first')
  const bl = lines(backlog)
  refuseTableRow(bl, id)
  const head = new RegExp(`^###\\s+${esc(id)}\\s+[—–-]\\s+`)
  const start = bl.findIndex((l) => head.test(l))
  if (start < 0) throw new MoveError(`${id} is not in FEATURE_BACKLOG.md any more`)
  let end = start + 1
  while (end < bl.length && !/^###?\s/.test(bl[end])) end++
  const span = blockedSpan(bl, start + 1, end)
  if (!span) throw new MoveError(ALREADY_ANSWERED)
  const asked = String(question ?? '').replace(/\s+/g, ' ').trim()
  const open = noteQuestions(span.text)
  if (asked && !open.includes(asked)) throw new MoveError(QUESTION_CHANGED)
  if (asked && open.length > 1) {
    const rest = open.filter((q, n) => n !== open.indexOf(asked))
    const lead = bl[span.start].match(/^\s*(?:[-*]\s+)?(\*\*)?Blocked:(\*\*)?/i)
    const kept = `${lead[0]} ${rest.join(' ')}${lead[1] && !lead[2] ? '**' : ''}` // "**Blocked: … **" keeps its closing stars
    const out = [...bl.slice(0, span.start), kept, `**Answered (${date}):** ${asked} → ${text}`, ...bl.slice(span.end)]
    return { backlog: join(out, backlog), question: asked, left: rest.length }
  }
  const line = `**Answered (${date}):** ${span.text} → ${text}`
  const out = [...bl.slice(0, span.start), line, ...bl.slice(span.end)]
  return { backlog: join(out, backlog), question: span.text, left: 0 }
}

/** BL-17: the values the owner can pick for an idea's reason; "none" takes the tag off. */
export const REASONS = ['waiting', 'paywall', 'decision', 'too-big', 'later', 'never', 'none']

/**
 * Set idea `ideaId`'s reason tag: any "[why: …]" in its lines is removed and "[why: <why>]" added at the end of its
 * last line ("none": only removed). → { ideas, changed }.
 */
export function setWhy(ideasText, ideaId, why) {
  if (!ID_RE.test(ideaId)) throw new MoveError(`"${ideaId}" is not an idea ID`)
  if (!REASONS.includes(why)) throw new MoveError(`"${why}" is not a reason (${REASONS.join(', ')})`)
  if (ideasText === null || ideasText === undefined) throw new MoveError('No ideas file')
  const il = lines(ideasText)
  const idea = findIdea(il, ideaId)
  if (!idea) throw new MoveError(`${ideaId} is not in the ideas file (moved already?)`)
  const out = [...il]
  for (let i = idea.start; i < idea.end; i++) out[i] = out[i].replace(/\s*\[why:[^\]]*\]/gi, '').trimEnd()
  if (why !== 'none') out[idea.end - 1] = `${out[idea.end - 1]} [why: ${why}]`
  const ideas = join(out, ideasText)
  return { ideas, changed: ideas !== join(il, ideasText) }
}

// one line, and no "[why: …]" of its own: that tag would be read as the idea's reason
const onePlain = (s) => String(s ?? '').replace(/\[why:[^\]]*\]/gi, '').replace(/\s+/g, ' ').trim()
/** BL-88: how such an idea starts, up to the owner's words; the page finds a row's wish in the ideas by it. */
export const siteChangeStart = (list, line) => `Public vs private, "${onePlain(list)}": "${onePlain(line)}" → `

/**
 * BL-82: "change this" on the Public vs private page: the owner's words about one line of SITES.md, added at the bottom
 * of the repo's IDEAS.md as the next free I ID, for Claude chat to turn into a backlog item. An ID that is only named in the
 * backlog or built list ("From I-3") is used too. No IDEAS.md yet → a new one. → { ideas, id }.
 */
export function addSiteChange({ ideasText, backlog, built, repo, list, line, words, date }) {
  const [said, quoted] = [onePlain(words), onePlain(line)]
  if (!said) throw new MoveError('Type what should change first')
  if (!quoted) throw new MoveError('No line of the list given')
  const text = ideasText ?? `# Ideas — ${repo}\n\n`
  const id = nextId('I', text, backlog, built)
  const il = lines(text).filter((l) => !/^\s*none yet\.?\s*$/i.test(l))
  while (il.length && !il.at(-1).trim()) il.pop()
  if (il.length && !/^(-|\s+\S)/.test(il.at(-1))) il.push('')
  return { ideas: join([...il, `- ${id} — ${siteChangeStart(list, line)}${said} (${date})`], text), id }
}

// ---- BL-27 / BL-28: batches (format: CLAUDE.md, "Batches") ----

const BATCH_ONE = /^\s*(?:[-*]\s+)?\*\*Batch:\*\*/
const SHORT_ONE = /^\s*\*\*In short:\*\*/
const ITEM_HEAD = /^###\s+([A-Z]{1,4}-\d+[a-z]?)\s+[—–-]\s+(.*)$/
export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** "## Ready"'s items: { start, lines (heading to last non-blank line), id, title, batch, blocked (note text or null) }. */
function readyItems(bl) {
  const ready = findSection(bl, 'ready')
  if (!ready) throw new MoveError('FEATURE_BACKLOG.md has no "## Ready" section')
  const items = []
  for (let i = ready.start + 1; i < ready.end; i++) {
    if (!/^###\s/.test(bl[i])) continue
    if (items.length) items.at(-1).end = i
    items.push({ start: i, end: ready.end })
  }
  for (const it of items) {
    let e = it.end
    while (e > it.start + 1 && !bl[e - 1].trim()) e--
    it.lines = bl.slice(it.start, e)
    const m = bl[it.start].match(ITEM_HEAD)
    it.id = m?.[1] ?? null
    it.title = (m?.[2] ?? bl[it.start].replace(/^###\s+/, '')).trim()
    it.batch = parseBatch(it.lines.slice(1).join('\n'))
    it.blocked = blockedSpan(it.lines, 1)?.text ?? null
  }
  return { ready, items }
}

/** The file with "## Ready"'s items in the order `items` (one blank line between); everything else as it was. */
function writeReady(bl, ready, before, items, like) {
  if (!before.length) return join(bl, like)
  const last = before.at(-1)
  const head = bl.slice(0, before[0].start)
  const gap = bl.slice(last.start + last.lines.length, ready.end)
  const body = items.flatMap((it, n) => (n ? ['', ...it.lines] : it.lines))
  return join([...head, ...body, ...gap, ...bl.slice(ready.end)], like)
}

/** An item's lines with its "**Batch:**" line set to `letter`, or removed (null). Put right under "**In short:**". */
function withBatchLine(itemLines, letter) {
  const out = itemLines.filter((l, i) => i === 0 || !BATCH_ONE.test(l))
  if (!letter) return out
  const short = out.findIndex((l, i) => i > 0 && SHORT_ONE.test(l))
  const at = itemLines.findIndex((l, i) => i > 0 && BATCH_ONE.test(l))
  // Keep the line where it was when it was already there; else right under "In short" (or the heading).
  const pos = at > 0 ? at : (short > 0 ? short : 0) + 1
  out.splice(pos, 0, `**Batch:** ${letter}`)
  return out
}

const heldHas = (bl, id) => {
  const held = findSection(bl, 'held')
  const head = new RegExp(`^###\\s+${esc(id)}\\s+[—–-]\\s`)
  return !!held && bl.some((l, i) => i > held.start && i < held.end && head.test(l))
}

/** The first letter A–Z no Ready item uses (except `skip`'s own). */
export function nextLetter(items, skip = null) {
  const used = new Set(items.filter((i) => i !== skip).map((i) => i.batch).filter(Boolean))
  return [...LETTERS].find((l) => !used.has(l)) ?? null
}

/**
 * BL-27: put Ready item `id` in batch `batch`: a letter used under Ready (the item moves after that batch's last item),
 * "new" (the next free letter, at the bottom of Ready) or "none" (no letter, at the bottom of Ready). Only the item's
 * "**Batch:**" line and its place change. → { backlog, letter, message }.
 */
export function setBatch({ backlog, id, batch }) {
  if (!ID_RE.test(String(id))) throw new MoveError(`"${id}" is not an item ID`)
  if (backlog === null || backlog === undefined) throw new MoveError('That repo has no FEATURE_BACKLOG.md')
  const want = String(batch ?? '').trim()
  const target = /^(new|none)$/i.test(want) ? want.toLowerCase() : want.toUpperCase()
  if (target !== 'new' && target !== 'none' && !/^[A-Z]$/.test(target)) throw new MoveError(`"${want}" is not a batch: pick a letter, "new" or "none"`)
  const bl = lines(backlog)
  refuseTableRow(bl, id)
  const { ready, items } = readyItems(bl)
  const item = items.find((i) => i.id === id)
  if (!item) {
    if (heldHas(bl, id)) throw new MoveError(`${id} is waiting for your OK, so it cannot be in a batch yet. Give it your OK first.`)
    throw new MoveError(`${id} is not in FEATURE_BACKLOG.md any more. Reload the page.`)
  }
  const rest = items.filter((i) => i !== item)
  let letter = null
  let at = rest.length // index in `rest` to insert at
  if (target === 'none') {
    if (!item.batch) throw new MoveError(`${id} is already on its own (not in a batch).`)
  } else if (target === 'new') {
    letter = nextLetter(items, item)
    if (!letter) throw new MoveError('Every letter from A to Z is used. Put the item in a batch that already exists.')
  } else {
    if (item.batch === target) throw new MoveError(`${id} is already in Batch ${target}.`)
    const last = rest.findLastIndex((i) => i.batch === target)
    if (last < 0) throw new MoveError(`There is no Batch ${target} under Ready. Pick "New batch" instead.`)
    letter = target
    at = last + 1
  }
  const moved = { ...item, lines: withBatchLine(item.lines, letter) }
  const order = [...rest.slice(0, at), moved, ...rest.slice(at)]
  const message = letter ? `${id} is now in ${target === 'new' ? 'a new batch, ' : ''}Batch ${letter}.` : `${id} is now on its own (not in a batch).`
  return { backlog: writeReady(bl, ready, items, order, backlog), letter, message }
}

const ID_IN_TEXT = /\b[A-Z]{1,4}-\d+[a-z]?\b/g

/** 1 → "1st", 2 → "2nd", 11 → "11th", 23 → "23rd". */
export function ordinal(n) {
  const t = n % 100
  const s = t >= 11 && t <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th')
  return `${n}${s}`
}

/**
 * Ready's items as batches, in the order their first item appears: { key, letter, items, open }. `ready`: IDs that are
 * blocked but ready to go again (BL-31: everything they wait for has shipped, so a chat builds them).
 */
function readyBatches(items, ready = []) {
  const by = new Map()
  for (const it of items) {
    const key = it.batch ? `batch:${it.batch}` : `item:${it.id ?? it.start}`
    if (!by.has(key)) by.set(key, { key, letter: it.batch, items: [] })
    by.get(key).items.push(it)
  }
  return [...by.values()].map((b) => ({ ...b, open: b.items.some((i) => !i.blocked || (i.id && ready.includes(i.id))) }))
}
const batchLabel = (b) => (b.letter ? `Batch ${b.letter}` : `${b.items[0].id ?? b.items[0].title} (on its own)`)

/**
 * BL-28: move Ready batch `batch` (a letter, or the ID of an item with no letter) as one block: to the top of Ready
 * ("top"), or one place up / down past the nearest batch a chat would build (one with an item that is not blocked).
 * Letters never change. → { backlog, message, warnings } (warnings: items that now come before what they wait for).
 */
export function orderBatch({ backlog, batch, to, ready: again = [] }) {
  if (backlog === null || backlog === undefined) throw new MoveError('That repo has no FEATURE_BACKLOG.md')
  if (!['top', 'up', 'down'].includes(to)) throw new MoveError(`"${to}" is not a place: pick top, up or down`)
  const want = String(batch ?? '').trim()
  const bl = lines(backlog)
  const { ready, items } = readyItems(bl)
  const batches = readyBatches(items, Array.isArray(again) ? again.map(String) : [])
  let idx
  if (/^[A-Za-z]$/.test(want)) idx = batches.findIndex((b) => b.letter === want.toUpperCase())
  else if (ID_RE.test(want)) idx = batches.findIndex((b) => b.items.some((i) => i.id === want))
  else throw new MoveError(`"${want}" is not a batch`)
  if (idx < 0) throw new MoveError(`${/^[A-Za-z]$/.test(want) ? `Batch ${want.toUpperCase()}` : want} is not under Ready any more. Reload the page.`)
  const moved = batches[idx]
  const name = batchLabel(moved)
  const order = [...batches]
  order.splice(idx, 1)
  if (to === 'top') {
    if (idx === 0) throw new MoveError(`${name} is already first.`)
    order.unshift(moved)
  } else if (to === 'up') {
    let j = idx - 1
    while (j >= 0 && !batches[j].open) j--
    if (j < 0) throw new MoveError(`${name} is already first.`)
    order.splice(j, 0, moved)
  } else {
    let j = idx + 1
    while (j < batches.length && !batches[j].open) j++
    if (j >= batches.length) throw new MoveError(`${name} is already last.`)
    order.splice(j, 0, moved) // `order` lost one before j, so this is right after batches[j]
  }
  // Its place among the batches a chat would build: "next", "2nd", "3rd"...
  const runs = order.filter((b) => b.open)
  const place = runs.indexOf(moved) + 1
  const message = !moved.open ? `${name} moved ${to === 'down' ? 'down' : 'up'}.` : place === 1 ? `${name} runs next.` : `${name} is now ${ordinal(place)}.`
  // Items that now come before an item they wait for (only pairs that involve the moved batch).
  const pos = new Map()
  order.forEach((b, n) => b.items.forEach((i) => i.id && pos.set(i.id, { n, b })))
  const warnings = []
  for (const b of order)
    for (const it of b.items) {
      if (!it.id || !it.blocked) continue
      const named = [...new Set(it.blocked.match(ID_IN_TEXT) ?? [])].filter((x) => x !== it.id)
      for (const x of named) {
        const there = pos.get(x)
        const here = pos.get(it.id)
        if (!there || there.n <= here.n || (b !== moved && there.b !== moved)) continue
        const runner = b.letter ? `if Batch ${b.letter} runs first` : 'if it runs first'
        warnings.push(`${it.id} waits for ${x} (${there.b.letter ? `Batch ${there.b.letter}` : 'on its own'}). It will be skipped ${runner}.`)
      }
    }
  const out = order.flatMap((b) => b.items)
  return { backlog: writeReady(bl, ready, items, out, backlog), message, warnings }
}

// ---- BL-29: a batch that is too big, or in two places ----

/** The most items one chat should build (CLAUDE.md, "Batches": 2 to 4 items). */
export const MAX_BATCH = 4

/**
 * What is wrong with each lettered batch, from Ready's items in file order (blocked ones count: they keep their
 * letter). → letter → { count, tooBig (more than MAX_BATCH items), split (its items are not next to each other) }.
 * Only letters with a problem are in the map.
 */
export function batchProblems(items) {
  const at = new Map()
  items.forEach((it, n) => it.batch && at.set(it.batch, [...(at.get(it.batch) ?? []), n]))
  const out = new Map()
  for (const [letter, idx] of at) {
    const tooBig = idx.length > MAX_BATCH
    const split = idx.some((n, k) => k > 0 && n !== idx[k - 1] + 1)
    if (tooBig || split) out.set(letter, { count: idx.length, tooBig, split })
  }
  return out
}

/**
 * BL-29: fix Ready batch `batch` (a letter).
 *   "together": the items of that letter after its first group (the first run of items next to each other) move up
 *               to sit right after that group, in the order they had.
 *   "split": a batch of more than four items: the first half (rounded up) keeps the letter, the second half gets the
 *            next free letter (as BL-27's "New batch") and sits right after the first half. A batch in two places is
 *            put together by this too.
 * Only "**Batch:**" lines and places change. → { backlog, message, letter (the new letter after a split, else null) }.
 */
export function fixBatch({ backlog, batch, fix }) {
  if (backlog === null || backlog === undefined) throw new MoveError('That repo has no FEATURE_BACKLOG.md')
  if (fix !== 'split' && fix !== 'together') throw new MoveError(`"${fix}" is not a fix: pick split or together`)
  const letter = String(batch ?? '').trim().toUpperCase()
  if (!/^[A-Z]$/.test(letter)) throw new MoveError(`"${batch}" is not a batch letter`)
  const bl = lines(backlog)
  const { ready, items } = readyItems(bl)
  const mine = items.filter((i) => i.batch === letter)
  if (!mine.length) throw new MoveError(`There is no Batch ${letter} under Ready any more. Reload the page.`)
  const problem = batchProblems(items).get(letter)
  const first = items.indexOf(mine[0])
  if (fix === 'together') {
    if (!problem?.split) throw new MoveError(`Batch ${letter} is already in one place.`)
    let end = first
    while (end + 1 < items.length && items[end + 1].batch === letter) end++
    const later = mine.filter((i) => items.indexOf(i) > end)
    const rest = items.filter((i) => !later.includes(i))
    const pos = rest.indexOf(items[end]) + 1
    const order = [...rest.slice(0, pos), ...later, ...rest.slice(pos)]
    return { backlog: writeReady(bl, ready, items, order, backlog), message: `Batch ${letter} is in one place again.`, letter: null }
  }
  if (!problem?.tooBig) throw new MoveError(`Batch ${letter} has ${mine.length} items: that already fits in one chat.`)
  const next = nextLetter(items)
  if (!next) throw new MoveError('Every letter from A to Z is used, so the batch cannot be split.')
  const keep = Math.ceil(mine.length / 2)
  const moved = mine.slice(keep).map((i) => ({ ...i, lines: withBatchLine(i.lines, next) }))
  const rest = items.filter((i) => !mine.includes(i))
  const pos = rest.filter((i) => items.indexOf(i) < first).length
  const order = [...rest.slice(0, pos), ...mine.slice(0, keep), ...moved, ...rest.slice(pos)]
  const ids = (list) => list.map((i) => i.id ?? i.title).join(', ')
  const message = `Batch ${letter} is split in two: Batch ${letter} has ${ids(mine.slice(0, keep))}; Batch ${next} has ${ids(moved)}.`
  return { backlog: writeReady(bl, ready, items, order, backlog), message, letter: next }
}

/**
 * BL-37: item `id` is in the plan and in the built list. Cut every "### id — …" block from FEATURE_BACKLOG.md
 * (whatever section it is in). Refused unless BUILT.md really lists the ID, so nothing unshipped is ever cut.
 * → { backlog, title }.
 */
export function cutPlanned({ backlog, built, id }) {
  if (!ID_RE.test(id)) throw new MoveError(`"${id}" is not an item ID`)
  if (backlog === null || backlog === undefined) throw new MoveError('That repo has no FEATURE_BACKLOG.md')
  const shipped = new RegExp(`^-\\s+${esc(id)}\\s+[—–-]\\s`, 'm')
  if (!shipped.test(String(built ?? '').replace(/\r\n?/g, '\n'))) throw new MoveError(`${id} is not in BUILT.md, so it stays in the plan.`)
  const head = new RegExp(`^###\\s+${esc(id)}\\s+[—–-]\\s+(.*)$`)
  let bl = lines(backlog)
  let title = null
  for (;;) {
    const start = bl.findIndex((l) => head.test(l))
    if (start < 0) break
    title ??= bl[start].match(head)[1].trim()
    let end = start + 1
    while (end < bl.length && !/^###?\s/.test(bl[end])) end++
    bl = [...bl.slice(0, start), ...bl.slice(end)]
  }
  if (title === null) throw new MoveError(`${id} is not in the plan any more. Reload the page.`)
  return { backlog: join(bl, backlog), title }
}
