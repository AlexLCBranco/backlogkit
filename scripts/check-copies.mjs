// BL-84: the same for the build runner's rule, one bullet of CLAUDE.md's "Batches" section (runnerRule).
// BL-86: and for the chain message's rule, the bullet after it (chainRule).
// BL-76: scripts/full-check.mjs is the same file in every repo with a full check. This reads each repo's copy on GitHub's
// main and fails, naming the repo, when one differs from this repo's or is missing. Runs daily (all-built workflow), or:
// node scripts/check-copies.mjs. cartolakit is dead and has none. A new repo with a full check: copy the file there and add its name here.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const COPY = 'scripts/full-check.mjs'
export const COPY_REPOS = ['bettracker', 'boardkit', 'calendarkit', 'excalidraw-slideshow', 'footykit', 'gauntlet', 'halftime-timer', 'linkkit', 'rotationkit', 'selfchat', 'statmuse-builder']

const plain = (t) => t.replace(/\r\n/g, '\n')

/** One plain sentence per copy that is not the same (none: []). `readCopy(repo)` → its text, or null when missing. */
export async function copyProblems(own, readCopy, repos = COPY_REPOS, name = COPY) {
  const found = await Promise.all(
    repos.map(async (repo) => {
      try {
        const text = await readCopy(repo)
        if (text === null) return `${repo} has no ${name}: copy it from backlogkit.`
        return plain(text) === plain(own) ? null : `${repo}'s ${name} is not the same as backlogkit's: copy it again.`
      } catch (e) {
        return `${repo}'s ${name} could not be read: ${e.message}`
      }
    }),
  )
  return found.filter(Boolean)
}

/** BL-84: the build runner's rule in a CLAUDE.md: its bullet, up to the next one; null when it is not there. */
export function runnerRule(claudeMd) {
  const m = /^- The build runner's sessions[^\n]*(?:\n {2}[^\n]*)*/m.exec(plain(claudeMd ?? ''))
  return m ? m[0] : null
}
/** BL-86: the same for the chain message's rule. */
export function chainRule(claudeMd) {
  const m = /^- The chain message[^\n]*(?:\n {2}[^\n]*)*/m.exec(plain(claudeMd ?? ''))
  return m ? m[0] : null
}
export const CHAIN_RULE = 'chain message rule in CLAUDE.md'
export const RULE = "build runner rule in CLAUDE.md"

/** With no token the raw address is read: GitHub's API then allows only 60 reads an hour, shared with other machines. */
export async function fromGitHub(repo, file = COPY, { token = process.env.ALL_BUILT_TOKEN?.trim(), fetchImpl = fetch } = {}) {
  const url = token ? `https://api.github.com/repos/AlexLCBranco/${repo}/contents/${file}?ref=main` : `https://raw.githubusercontent.com/AlexLCBranco/${repo}/main/${file}`
  const r = await fetchImpl(url, {
    headers: { accept: 'application/vnd.github.raw+json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    signal: AbortSignal.timeout(30_000),
  })
  if (r.status === 404) return null
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`)
  return r.text()
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const problems = await copyProblems(readFileSync(new URL('./full-check.mjs', import.meta.url), 'utf8'), (repo) => fromGitHub(repo))
  const claudeMd = readFileSync(new URL('../CLAUDE.md', import.meta.url), 'utf8')
  const theirs = new Map(COPY_REPOS.map((repo) => [repo, fromGitHub(repo, 'CLAUDE.md')])) // read once for both rules
  for (const p of theirs.values()) p.catch(() => {}) // a failed read is named by copyProblems
  for (const [read, name] of [[runnerRule, RULE], [chainRule, CHAIN_RULE]])
    problems.push(...(await copyProblems(read(claudeMd), async (repo) => read(await theirs.get(repo)), COPY_REPOS, name)))
  for (const p of problems) console.error(`check-copies: ${p}`)
  if (!problems.length) console.log(`check-copies: ${COPY}, the ${RULE} and the ${CHAIN_RULE} are the same in all ${COPY_REPOS.length} repos`)
  process.exitCode = problems.length ? 1 : 0
}
