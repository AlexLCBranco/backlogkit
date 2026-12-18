// BL-71: the branch of this repo that holds the three live files (RUN_LIST.md, RUNNER_CHECK.md, RUNNER_STATUS.md). Vercel
// creates a deployment for every push to main, also one it then cancels, and each counts against the free plan's 100 a
// day for all projects. Git deployments are off for this branch (vercel.json, here on main and on the branch itself), so
// a save there creates none. The site (api/move.ts) and the runner (scripts/build-runner.ts) save there; lib/github.mjs
// reads from there. The branch has its own history and only these files: never merge it into main.
export const STATE_BRANCH = 'runner-state'

/** The branch's own vercel.json. The runner writes it with every save, so the branch can never start deploying. */
export const STATE_VERCEL_JSON = `{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "git": { "deploymentEnabled": { "${STATE_BRANCH}": false } }
}
`
