// BL-72: decides whether a push to main needs a new deployment, and starts it (.github/workflows/deploy.yml).
// Vercel counts every deployment it creates against the free plan's 100 a day, also one it then skips, and can't look at
// which files changed first. So its automatic deployments are off for main (vercel.json), and this starts one through a
// Deploy Hook (secret VERCEL_DEPLOY_HOOK) unless the push only changed list files, which the site reads live.
// The hook builds the newest commit on main. Anything unclear deploys; any failure exits 1, so the push's check goes red.
import { pathToFileURL } from 'node:url'
import { changedFiles } from './ignore-build.mjs'

export const LIST_FILES = ['FEATURE_BACKLOG.md', 'BUILT.md', 'IDEAS.md', 'UNASSIGNED_IDEAS.md', 'REPORTS.md', 'ALL_BUILT.md', 'ALL_BACKLOG.md', 'ALL_IDEAS.md']

/** `files`: what the push changed; null when git can't tell. Only a readable, non-empty, lists-only push needs no deploy. */
export const needsDeploy = (files) => !files || files.length === 0 || !files.every((f) => LIST_FILES.includes(f))

/** Calls the hook once (no retry: a second call could make a second deployment). Throws unless Vercel accepts it. */
export async function startDeploy(hook, fetchFn = fetch) {
  if (!hook) throw new Error('The secret VERCEL_DEPLOY_HOOK is missing, so nothing was deployed.')
  const r = await fetchFn(hook, { method: 'POST', signal: AbortSignal.timeout(30_000) })
  if (!r.ok) throw new Error(`Vercel refused the deployment (HTTP ${r.status}), so nothing was deployed.`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const files = changedFiles(process.env.BEFORE || 'no-earlier-commit')
  console.log(files ? `Changed: ${files.join(', ') || 'nothing'}` : 'Changed files unknown.')
  if (!needsDeploy(files)) console.log('Only list files changed: no deployment.')
  else {
    try {
      await startDeploy(process.env.VERCEL_DEPLOY_HOOK)
      console.log('Deployment started on Vercel.')
    } catch (e) {
      console.error(`::error::${e.message}`)
      process.exitCode = 1
    }
  }
}
