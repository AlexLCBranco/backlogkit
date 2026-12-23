// BL-76: scripts/full-check.mjs is the same file in every repo with a full check. This reads each repo's copy on GitHub's
// main and fails, naming the repo, when one differs from this repo's or is missing. Runs daily (all-built workflow), or:
// node scripts/check-copies.mjs. cartolakit is dead and has none. A new repo with a full check: copy the file there and add its name here.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const COPY = 'scripts/full-check.mjs'
export const COPY_REPOS = ['bettracker', 'boardkit', 'calendarkit', 'excalidraw-slideshow', 'footykit', 'gauntlet', 'halftime-timer', 'linkkit', 'rotationkit', 'selfchat', 'statmuse-builder']

const plain = (t) => t.replace(/\r\n/g, '\n')

/** One plain sentence per copy that is not the same (none: []). `readCopy(repo)` → its text, or null when missing. */
export async function copyProblems(own, readCopy, repos = COPY_REPOS) {
  const found = await Promise.all(
    repos.map(async (repo) => {
      try {
        const text = await readCopy(repo)
        if (text === null) return `${repo} has no ${COPY}: copy it from backlogkit.`
        return plain(text) === plain(own) ? null : `${repo}'s ${COPY} is not the same as backlogkit's: copy it again.`
      } catch (e) {
        return `${repo}'s ${COPY} could not be read: ${e.message}`
      }
    }),
  )
  return found.filter(Boolean)
}

async function fromGitHub(repo) {
  const token = process.env.ALL_BUILT_TOKEN?.trim()
  const r = await fetch(`https://api.github.com/repos/AlexLCBranco/${repo}/contents/${COPY}?ref=main`, {
    headers: { accept: 'application/vnd.github.raw+json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    signal: AbortSignal.timeout(30_000),
  })
  if (r.status === 404) return null
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`)
  return r.text()
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const problems = await copyProblems(readFileSync(new URL('./full-check.mjs', import.meta.url), 'utf8'), fromGitHub)
  for (const p of problems) console.error(`check-copies: ${p}`)
  if (!problems.length) console.log(`check-copies: ${COPY} is the same in all ${COPY_REPOS.length} repos`)
  process.exitCode = problems.length ? 1 : 0
}
