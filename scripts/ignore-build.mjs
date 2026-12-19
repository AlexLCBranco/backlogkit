// BL-55: Vercel's "Ignored Build Step" (vercel.json ignoreCommand). A push whose only change is RUN_LIST.md (the run
// list the site saves) must not redeploy the site: the page reads the list live through /api/projects.
// BL-71: these files now live on the runner-state branch, where Vercel creates no deployment at all (a build skipped here
// still counts against the 100 a day). This stays as a net for an old copy of the site or the runner saving to main.
// Vercel clones only the newest 10 commits: with more of them since the last deploy, git can't tell, so it builds.
// Exit 0 = Vercel skips this build; exit 1 = it builds. Anything unclear (no earlier commit to compare with) builds.
// Compares with the last deployed commit (VERCEL_GIT_PREVIOUS_SHA), else the parent commit.
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

/** Only files the site never needs a new build for: RUN_LIST.md, RUNNER_CHECK.md (BL-58, the runner's PC check) and RUNNER_STATUS.md (BL-62, its run). All are read live. */
export const LIVE_FILES = ['RUN_LIST.md', 'RUNNER_CHECK.md', 'RUNNER_STATUS.md']
export const onlyRunList = (files) => files.length > 0 && files.every((f) => LIVE_FILES.includes(f))

/** The files changed between `base` and HEAD in `cwd`; null when git can't tell. */
export function changedFiles(base, cwd = process.cwd()) {
  try {
    return execFileSync('git', ['diff', '--name-only', '--no-renames', base, 'HEAD'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').map((l) => l.trim()).filter(Boolean)
  } catch {
    return null
  }
}

/** 0 = skip the build, 1 = build. */
export function decide(env = process.env, cwd = process.cwd()) {
  const files = changedFiles(env.VERCEL_GIT_PREVIOUS_SHA || 'HEAD^', cwd)
  return files && onlyRunList(files) ? 0 : 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const code = decide()
  console.log(code === 0 ? 'Only RUN_LIST.md / RUNNER_CHECK.md / RUNNER_STATUS.md changed: no new build (the site reads them live).' : 'The site changed: build.')
  process.exit(code)
}
