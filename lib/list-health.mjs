// The owner's list rules (CLAUDE.md, "Feature backlog, built list and ideas" and "backlogkit formats"), in one place:
// scripts/check-lists.mjs (this repo's own lists, before a push), the site's health line on top of Home (BL-37, every
// repo's lists as /api/projects parsed them) and the daily all-built workflow (BL-38, every real repo) all use these.
// Each problem is said in plain words with real names, and carries the sentence to paste in that project's Claude
// Code chat to fix it ("copy").

const WHERE = { 'FEATURE_BACKLOG.md': 'the plan', 'BUILT.md': 'the built list', 'IDEAS.md': 'the ideas', 'UNASSIGNED_IDEAS.md': 'the unassigned ideas' }

/** The "Item IDs are BL-1" line's prefix ("BL"), or null when the backlog has none. */
export function declaredPrefix(backlog) {
  return String(backlog ?? '').match(/Item IDs are ([A-Z]{1,4})-1\b/)?.[1] ?? null
}

/**
 * BL-40: the highest number written with this prefix anywhere in the given texts (the repo's three lists: headings,
 * built lines, and also inside another item's text, a "Blocked:" line or a "From" line). None → 0.
 */
export function highestNumber(prefix, ...texts) {
  if (!prefix) return 0
  let max = 0
  // The "Item IDs are BL-1, BL-2, ..." line only shows the format: a new repo with no items yet has nothing missing.
  for (const t of texts) for (const m of String(t ?? '').replace(/^.*Item IDs are [^\n]*/gm, '').matchAll(new RegExp(`\\b${prefix}-(\\d+)`, 'g'))) max = Math.max(max, Number(m[1]))
  return max
}

/**
 * BL-48: the IDs a FEATURE_BACKLOG.md writes where an item would start: a heading ("### SC-5 — title", any level), a
 * table row's first cell ("| SC-5 | title |") or a list line ("- SC-5 — title"). Only the repo's own ID letters when
 * known (else any but idea IDs, I- and U-). IDs named inside text (a "From" or "Blocked:" line, a spec) are not counted.
 */
export function writtenIds(backlog, prefix = null) {
  const id = prefix ? `${prefix}-\\d+[a-z]?` : '(?![IU]-)[A-Z]{1,4}-\\d+[a-z]?'
  const at = [
    new RegExp(`^#{1,6}\\s+(?:\\*\\*)?(${id})(?![\\w-])`),
    new RegExp(`^\\s*\\|\\s*(?:\\*\\*)?(${id})(?:\\*\\*)?\\s*\\|`),
    new RegExp(`^[-*]\\s+(?:\\*\\*)?(${id})(?:\\*\\*)?\\s+[—–-]\\s`),
  ]
  const out = []
  for (const line of String(backlog ?? '').split(/\r?\n/))
    for (const re of at) {
      const m = line.match(re)
      if (m) {
        out.push(m[1])
        break
      }
    }
  return [...new Set(out)]
}

const twice = (list) => [...new Set(list.filter((x, i) => x && list.indexOf(x) !== i))]

/**
 * One repo's list problems. `repo` null = this repo's UNASSIGNED_IDEAS.md (pass its ideas as `unassigned`).
 * BL-40: `highest` (the highest number this repo's lists name, see highestNumber; only for a declared prefix) turns on
 * the "in no list" check: every number from 1 to it must be a planned item, a built item or in `dropped`
 * (the "Dropped:" line's IDs, plus the IDs of built lines under "### Internal").
 * BL-48: `written` (writtenIds of the repo's FEATURE_BACKLOG.md) turns on the "unread" check: an ID written where an
 * item starts that BacklogKit did not read as an item, and that is not built or dropped either (it would be silently
 * left out of every page). Such an ID is not also reported as "in no list".
 * → [{ kind: 'both' | 'twice' | 'prefix' | 'short' | 'reason' | 'missing' | 'unread', repo, id, file, text, copy, idea? }]
 */
export function listProblems({ repo = null, prefix = null, planned = [], built = [], ideas = [], unassigned = [], highest = 0, dropped = [], written = [] }) {
  const name = repo ?? 'Unassigned ideas'
  const out = []
  const add = (kind, id, file, text, copy, extra = {}) =>
    out.push({ kind, repo, id, file, text: `${name} ${id} ${text}`, copy: repo ? `In ${repo}: ${copy}` : `In backlogkit: ${copy}`, ...extra })
  const items = planned.filter((s) => s.kind !== 'other').flatMap((s) => s.items.map((i) => ({ ...i, section: s.kind })))
  const plannedIds = items.map((i) => i.id).filter(Boolean)
  const builtIds = built.flatMap((d) => d.items.map((i) => i.id)).filter(Boolean)

  for (const id of new Set(plannedIds))
    if (builtIds.includes(id))
      add('both', id, 'FEATURE_BACKLOG.md', 'is in the plan and in the built list.', `${id} is in FEATURE_BACKLOG.md and in BUILT.md. It has shipped, so cut it from FEATURE_BACKLOG.md and push.`)
  for (const [file, list] of [['FEATURE_BACKLOG.md', plannedIds], ['BUILT.md', builtIds], ['IDEAS.md', ideas.map((i) => i.id)], ['UNASSIGNED_IDEAS.md', unassigned.map((i) => i.id)]])
    for (const id of twice(list))
      add('twice', id, file, `is in ${WHERE[file]} twice.`, `${id} appears twice in ${file}. Look at both: keep one, and if the other is a different item give it the next free ID. Then push.`)
  if (prefix)
    for (const [file, list] of [['FEATURE_BACKLOG.md', plannedIds], ['BUILT.md', builtIds]])
      for (const id of new Set(list))
        if (!id.startsWith(`${prefix}-`))
          add('prefix', id, file, `in ${WHERE[file]} does not start with ${prefix}-, the letters this project's IDs use.`, `${id} in ${file} does not use this repo's ID letters ${prefix}-. Give it the next free ${prefix}- ID (and fix every line that names it), then push.`)
  const read = new Set([...plannedIds, ...builtIds, ...dropped])
  const unread = written.filter((id) => !read.has(id))
  for (const id of unread)
    add('unread', id, 'FEATURE_BACKLOG.md', 'is written in the plan, but BacklogKit could not read it as an item, so the site leaves it out.', `${id} in FEATURE_BACKLOG.md is not written the way BacklogKit reads an item. Write it as a heading "### ${id} — <title>" (or as a table row "| ${id} | <title> | <notes> |" under "## Ready"), then push.`)
  if (prefix && highest) {
    const number = (id) => Number(id.match(new RegExp(`^${prefix}-(\\d+)`))?.[1] ?? 0)
    const known = new Set([...plannedIds, ...builtIds, ...dropped, ...unread].map(number))
    for (let n = 1; n <= highest; n++)
      if (!known.has(n)) {
        const id = `${prefix}-${n}`
        add('missing', id, 'FEATURE_BACKLOG.md', 'is in no list.', id + ' is not in FEATURE_BACKLOG.md or BUILT.md. Find it in git history (`git log -S"' + id + '" -- FEATURE_BACKLOG.md BUILT.md`). If it shipped, add its line to BUILT.md; if it was never built, put its spec back in FEATURE_BACKLOG.md; if I dropped it on purpose, add it to the Dropped line. Then push.')
      }
  }
  for (const i of items)
    if (i.section === 'ready' && i.id && !i.short)
      add('short', i.id, 'FEATURE_BACKLOG.md', 'has no one-line summary (the “In short” line).', `${i.id} in FEATURE_BACKLOG.md has no **In short:** line. Add it as the first line under its heading: one plain sentence on what I will see change. Then push.`)
  for (const [file, list] of [['IDEAS.md', ideas], ['UNASSIGNED_IDEAS.md', unassigned]])
    for (const idea of list)
      if (idea.badWhy)
        add('reason', idea.id ?? `“${idea.text}”`, file, `has a reason the site doesn't know ("${idea.badWhy}").`, `${idea.id ?? `“${idea.text}”`} in ${file} has the reason tag [why: ${idea.badWhy}], which BacklogKit doesn't know. Change it to one of waiting, paywall, decision, too-big, later or never (ask me which if it isn't clear), then push.`, { idea })
  return out
}

/** Every repo's problems (and the unassigned ideas'), from /api/projects' data. Unread repos are left out. */
export function allListProblems(data) {
  return [
    ...data.projects.filter((p) => !p.error).flatMap((p) => listProblems({ repo: p.repo, prefix: p.prefix ?? null, planned: p.planned, built: p.built, ideas: p.ideas, highest: p.highest ?? 0, dropped: p.dropped ?? [], written: p.written ?? [] })),
    ...listProblems({ repo: null, unassigned: data.unassigned?.ideas ?? [] }),
  ]
}
/**
 * BL-38: what only the daily check of the real repos looks for: a repo whose lists the parser could not read, and
 * items the parser returned without an ID (planned items, ideas) or without a title (anything). → plain sentences.
 */
export function parserProblems(data) {
  const out = []
  for (const p of data.projects) {
    if (p.parseError) {
      out.push(`${p.repo}: the lists could not be read (${p.parseError}).`)
      continue
    }
    if (p.error) continue
    for (const s of p.planned.filter((x) => x.kind !== 'other')) // headings outside Ready/Held (a spec's sub-headings) are not items
      for (const i of s.items) {
        if (!i.id) out.push(`${p.repo}: a planned item has no ID ("### ${i.heading}").`)
        if (!i.title) out.push(`${p.repo}: ${i.id ?? 'a planned item'} has no title.`)
      }
    for (const d of p.built) for (const i of d.items) if (!i.title) out.push(`${p.repo}: ${i.id ?? 'a built item'} on ${d.date} has no title.`)
    for (const i of p.ideas) {
      if (!i.id) out.push(`${p.repo}: an idea has no ID ("${i.text}").`)
      if (!i.text) out.push(`${p.repo}: ${i.id ?? 'an idea'} has no text.`)
    }
  }
  for (const i of data.unassigned?.ideas ?? []) {
    if (!i.id) out.push(`Unassigned ideas: an idea has no ID ("${i.text}").`)
    if (!i.text) out.push(`Unassigned ideas: ${i.id ?? 'an idea'} has no text.`)
  }
  return out
}
