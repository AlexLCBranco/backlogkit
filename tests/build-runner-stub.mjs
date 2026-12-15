// BL-52 tests: stands in for `claude` (the real one is never run in tests). STUB_MODE says what the "session" does:
//   ship    builds the IDs it was told: cuts them from FEATURE_BACKLOG.md, adds them to BUILT.md, commits and pushes
//   nothing says something and ships nothing
//   limit   says the usage limit is reached and ships nothing
// Every prompt it gets is appended to STUB_LOG (one per line).
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const prompt = process.argv[process.argv.length - 1]
if (process.env.STUB_LOG) appendFileSync(process.env.STUB_LOG, `${JSON.stringify({ cwd: process.cwd(), args: process.argv.slice(2) })}\n`)
const mode = process.env.STUB_MODE ?? 'ship'
if (mode === 'limit') {
  console.log(JSON.stringify({ type: 'result', is_error: true, result: "Claude AI usage limit reached. You've hit your limit · resets 5pm" }))
  process.exit(1)
}
if (mode === 'nothing') {
  console.log(JSON.stringify({ type: 'result', is_error: false, result: 'Backlog is empty. I built nothing.' }))
  process.exit(0)
}
const says = prompt.slice(prompt.indexOf('says'), prompt.indexOf('If you read'))
const ids = says.match(/\b[A-Z]{1,4}-\d+\b/g) ?? []
let backlog = readFileSync('FEATURE_BACKLOG.md', 'utf8')
let built = readFileSync('BUILT.md', 'utf8')
const version = `1.0.${(built.match(/^- /gm) ?? []).length + 1}`
const lines = []
for (const id of ids) {
  const at = backlog.indexOf(`### ${id} — `)
  // the item ends where the next item or the next section starts (never cut a '## ' heading)
  const ends = ['\n### ', '\n## '].map((h) => backlog.indexOf(h, at + 1)).filter((i) => i >= 0)
  const end = ends.length ? Math.min(...ends) : backlog.length
  const title = backlog.slice(at, end).split('\n')[0].replace(/^### \S+ — /, '')
  backlog = backlog.slice(0, at) + backlog.slice(end + 1)
  lines.push(`- ${id} — ${title} (v${version})`)
}
built = built.replace(/^(# .*\n)/, `$1\n## 2026-12-15\n${lines.join('\n')}\n`)
writeFileSync('FEATURE_BACKLOG.md', backlog)
writeFileSync('BUILT.md', built)
execFileSync('git', ['commit', '-qam', `ship ${ids.join(' ')}`])
execFileSync('git', ['push', '-q', 'origin', 'main'])
console.log(JSON.stringify({ type: 'result', is_error: false, result: `Built ${ids.join(', ')} (v${version}).` }))
