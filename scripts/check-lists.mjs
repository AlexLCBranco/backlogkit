// Guard for the owner's lists (CLAUDE.md, "Feature backlog, built list and ideas"), run by check-version before a push.
// The list rules live in lib/list-health.mjs, shared with the site's health line (BL-37) and the daily check of
// every repo (BL-38). Here only: FEATURE_BACKLOG.md must name this repo's prefix ("Item IDs are XX-1"), and
// package.json's version must have a BUILT.md entry (skipped where BUILT.md says "No version numbers here").
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { declaredPrefix, highestNumber, listProblems, writtenIds } from '../lib/list-health.mjs'
import { parseBacklog, parseBuiltDays, parseDropped, parseIdeas, parseInternalIds, parseUnassignedIdeas } from '../lib/lists.mjs'

export function checkLists(dir = '.') {
  const read = (file) => (existsSync(`${dir}/${file}`) ? readFileSync(`${dir}/${file}`, 'utf8') : '')
  const built = read('BUILT.md')
  const backlog = read('FEATURE_BACKLOG.md')
  const prefix = declaredPrefix(backlog)
  const errors = []
  if (backlog && !prefix) errors.push('FEATURE_BACKLOG.md has no "Item IDs are XX-1" line naming this repo\'s prefix')
  const problems = listProblems({
    repo: 'this repo',
    prefix,
    planned: parseBacklog(backlog),
    built: parseBuiltDays(built),
    ideas: parseIdeas(read('IDEAS.md')),
    unassigned: parseUnassignedIdeas(read('UNASSIGNED_IDEAS.md')),
    highest: highestNumber(prefix, backlog, built, read('IDEAS.md')), // BL-40: a number in no list
    dropped: [...parseDropped(backlog), ...parseInternalIds(built)],
    written: writtenIds(backlog, prefix), // BL-48: an item the reader skipped
  })
  errors.push(...problems.map((p) => `${p.text} Fix: ${p.copy.replace(/^In [^:]+: /, '')}`))
  const version = JSON.parse(read('package.json') || '{}').version
  if (version && version !== '0.0.0' && !built.includes('No version numbers here') && !new RegExp(`(?<![\d.])${version.replace(/\./g, '\.')}(?!\d)`).test(built))
    errors.push(`package.json is ${version} but BUILT.md has no entry for it: add "## <date> — v${version}" with what shipped`)
  return errors
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const errors = checkLists()
  if (errors.length) {
    console.error(`check-lists failed (rules: CLAUDE.md, "Feature backlog, built list and ideas"):\n- ${errors.join('\n- ')}`)
    process.exit(1)
  }
  console.log('check-lists: ok')
}
