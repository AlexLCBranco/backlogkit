// BL-52 tests: stands in for `claude` (the real one is never run in tests). STUB_MODE says what the "session" does:
//   ship    builds the IDs it was told: cuts them from FEATURE_BACKLOG.md, adds them to BUILT.md, commits and pushes
//   nothing says something and ships nothing
//   limit   says the usage limit is reached and ships nothing
// Every prompt it gets is appended to STUB_LOG (one per line).
// BL-55: STUB_SKIP=AL-1,BE-2: a session told any of these IDs ships nothing (as "nothing"), whatever STUB_MODE says.
// BL-54: `--help` prints a help text (STUB_HELP=old: one with no --model / --effort). The model check's tiny session
// (prompt "Reply with the word OK.") answers OK, or is refused when --model is STUB_REFUSE_MODEL.
// STUB_REPORT says which model the session's JSON names: unset = none, "asked" = the --model it got, else that name.
// BL-66: with --output-format stream-json (a build session) it streams like claude: an init line, STUB_STEPS step
// lines (default 2) STUB_STEP_MS apart, then it is quiet for STUB_QUIET_MS before its answer (the result line).
import { appendFileSync, readFileSync, writeFileSync, writeSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const prompt = process.argv[process.argv.length - 1]
// BL-65: the folder's commit when the session starts (to see the runner did not pull first); null outside a repo
let head = null
try {
  head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
} catch {}
if (process.env.STUB_LOG) appendFileSync(process.env.STUB_LOG, `${JSON.stringify({ cwd: process.cwd(), args: process.argv.slice(2), head })}\n`)
const args = process.argv.slice(2)
const flag = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)
if (args.includes('--help')) {
  console.log(process.env.STUB_HELP === 'old'
    ? 'Usage: claude [options]\n  -p, --print   Print response and exit'
    : 'Usage: claude [options]\n  --effort <level>   Effort level for the current session\n                     (low, medium, high, xhigh, max)\n  --model <model>    Model for the current session.')
  process.exit(0)
}
const report = process.env.STUB_REPORT === 'asked' ? flag('--model') : process.env.STUB_REPORT
const usage = report ? { modelUsage: { [report]: { canonicalModel: report, costUSD: 0 } } } : {}
const stream = flag('--output-format') === 'stream-json'
const sleep = (ms) => ms > 0 && Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
const say = (o) => writeSync(1, `${JSON.stringify(o)}\n`)
const out = (o) => (stream ? say({ ...o, type: 'result' }) : console.log(JSON.stringify(o)))
if (stream && prompt !== 'Reply with the word OK.') {
  say({ type: 'system', subtype: 'init', model: flag('--model') ?? 'stub' })
  const steps = Number(process.env.STUB_STEPS ?? 2)
  for (let i = 1; i <= steps; i++) {
    sleep(Number(process.env.STUB_STEP_MS ?? 0))
    say({ type: 'assistant', message: { content: [{ type: 'text', text: `Step ${i}.` }] } })
  }
  sleep(Number(process.env.STUB_QUIET_MS ?? 0))
}
if (prompt === 'Reply with the word OK.') {
  if (flag('--model') && flag('--model') === process.env.STUB_REFUSE_MODEL) {
    console.log(JSON.stringify({ type: 'result', is_error: true, modelUsage: {}, result: `There's an issue with the selected model (${flag('--model')}). It may not exist or you may not have access to it.` }))
    process.exit(1)
  }
  console.log(JSON.stringify({ type: 'result', is_error: false, result: 'OK', ...usage }))
  process.exit(0)
}
const says = prompt.slice(prompt.indexOf('says'), prompt.indexOf('The build runner started'))
const ids = says.match(/\b[A-Z]{1,4}-\d+\b/g) ?? []
const skip = (process.env.STUB_SKIP ?? '').split(',').filter(Boolean)
const mode = ids.some((i) => skip.includes(i)) ? 'nothing' : (process.env.STUB_MODE ?? 'ship')
if (mode === 'limit') {
  out({ type: 'result', is_error: true, result: "Claude AI usage limit reached. You've hit your limit · resets 5pm" })
  process.exit(1)
}
if (mode === 'nothing') {
  out({ type: 'result', is_error: false, result: 'Backlog is empty. I built nothing.', ...usage })
  process.exit(0)
}
let backlog = readFileSync('FEATURE_BACKLOG.md', 'utf8').replace(/\r\n/g, '\n') // BL-65: a rebase may check files out with CRLF
let built = readFileSync('BUILT.md', 'utf8').replace(/\r\n/g, '\n')
const version = `1.0.${(built.match(/^- /gm) ?? []).length + 1}`
const lines = []
// BL-67: STUB_LEAVE=AL-2: ships the batch's other IDs but leaves these in the backlog (half a batch).
const leave = (process.env.STUB_LEAVE ?? '').split(',').filter(Boolean)
for (const id of ids.filter((i) => !leave.includes(i))) {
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
// BL-65: main may have moved since the folder was last pulled (a cut-off batch's folder is not pulled first)
execFileSync('git', ['pull', '-q', '--rebase', 'origin', 'main'])
execFileSync('git', ['push', '-q', 'origin', 'main'])
out({ type: 'result', is_error: false, result: `Built ${ids.join(', ')} (v${version}).`, ...usage })
