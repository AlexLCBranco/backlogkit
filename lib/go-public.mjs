// BL-47: GO_PUBLIC.md, at the top of a repo: the steps left before its site is shown to strangers. Format (same in
// every repo): a "Public name: <name>" line, a "Status: <text>" line, then a "## Steps" section with one step per line,
// "- [ ] <who>: <step>" open or "- [x] <who>: <step>" done (<who> is Owner, Claude chat or Claude Code). Every other
// "##" section after the steps is notes: kept as written, never parsed. Never throws.
export const GO_PUBLIC = 'GO_PUBLIC.md'

/** The people a step can be for, and what the page calls them. */
export const WHO = { owner: 'You', 'claude chat': 'Claude chat', 'claude code': 'Claude Code' }

const field = (lines, name) => {
  const re = new RegExp(`^${name}:\\s*(.*)$`, 'i')
  for (const l of lines) {
    if (/^##\s/.test(l)) break // only the lines above the first section
    const m = l.trim().match(re)
    if (m) return m[1].trim() || null
  }
  return null
}

/** GO_PUBLIC.md's text → { publicName, status, hasSteps, steps: [{ done, who, text }], notes }. null text → null. */
export function parseGoPublic(text) {
  if (text === null || text === undefined) return null
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n')
  const out = { publicName: field(lines, 'Public name'), status: field(lines, 'Status'), hasSteps: false, steps: [], notes: '' }
  const start = lines.findIndex((l) => /^##\s+steps\s*$/i.test(l.trim()))
  if (start < 0) return out
  out.hasSteps = true
  let i = start + 1
  for (; i < lines.length && !/^##\s/.test(lines[i]); i++) {
    const m = lines[i].match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/)
    if (!m) continue
    const body = m[2].trim()
    const w = body.match(/^(owner|claude chat|claude code)\s*:\s*(.*)$/i)
    out.steps.push({ done: m[1] !== ' ', who: w ? WHO[w[1].toLowerCase()] : null, text: w ? w[2].trim() : body })
  }
  out.notes = lines.slice(i).join('\n').trim()
  return out
}
