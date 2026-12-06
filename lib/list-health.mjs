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

const twice = (list) => [...new Set(list.filter((x, i) => x && list.indexOf(x) !== i))]

/**
 * One repo's list problems. `repo` null = this repo's UNASSIGNED_IDEAS.md (pass its ideas as `unassigned`).
 * → [{ kind: 'both' | 'twice' | 'prefix' | 'short' | 'reason', repo, id, file, text, copy, idea? }]
 */
export function listProblems({ repo = null, prefix = null, planned = [], built = [], ideas = [], unassigned = [] }) {
  const name = repo ?? 'Unassigned ideas'
  const out = []
  const add = (kind, id, file, text, copy, extra = {}) =>
    out.push({ kind, repo, id, file, text: `${name} ${id} ${text}`, copy: repo ? `In ${repo}: ${copy}` : `In backlogkit: ${copy}`, ...extra })
  const items = planned.flatMap((s) => s.items.map((i) => ({ ...i, section: s.kind })))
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
  for (const i of items)
    if (i.section === 'ready' && i.id && !i.short)
      add('short', i.id, 'FEATURE_BACKLOG.md', 'has no one-line summary (the “In short” line).', `${i.id} in FEATURE_BACKLOG.md has no **In short:** line. Add it as the first line under its heading: one plain sentence on what I will see change. Then push.`)
  for (const [file, list] of [['IDEAS.md', ideas], ['UNASSIGNED_IDEAS.md', unassigned]])
    for (const idea of list)
      if (idea.badWhy)
        add('reason', idea.id ?? `“${idea.text}”`, file, `has a reason the site doesn't know ("${idea.badWhy}").`, `${idea.id ?? `“${idea.text}”`} in ${file} has the reason tag [why: ${idea.badWhy}], which backlogkit doesn't know. Change it to one of waiting, paywall, decision, too-big, later or never (ask me which if it isn't clear), then push.`, { idea })
  return out
}

/** Every repo's problems (and the unassigned ideas'), from /api/projects' data. Unread repos are left out. */
export function allListProblems(data) {
  return [
    ...data.projects.filter((p) => !p.error).flatMap((p) => listProblems({ repo: p.repo, prefix: p.prefix ?? null, planned: p.planned, built: p.built, ideas: p.ideas })),
    ...listProblems({ repo: null, unassigned: data.unassigned?.ideas ?? [] }),
  ]
}
