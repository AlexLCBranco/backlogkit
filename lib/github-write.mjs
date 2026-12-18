// Writing to the owner's repos (BL-11): read files at a branch's head commit, then commit changed files on top of
// exactly that commit (Git Data API: one commit for all files). If the branch moved meanwhile GitHub refuses the
// update (not a fast-forward) and nothing is written; the caller reads again and retries. Server side only
// (api/move.ts); the token is used in request headers here and scrubbed from every error message.
import { OWNER } from './github.mjs'

export class WriteError extends Error {
  constructor(status, what) {
    super(`${what}: HTTP ${status}${status === 401 ? ' (token rejected)' : status === 403 ? ' (token lacks write access, or rate limit)' : status === 404 ? ' (not found, or the token cannot see it)' : ''}`)
    this.status = status
  }
}

/** BL-49: a write GitHub did not keep (an error while writing, or the branch is not at the new commit afterwards). */
export class NotSavedError extends Error {
  constructor(reason, status) {
    super(reason)
    this.reason = reason
    this.status = status
  }
}

/** How long to wait before each read of the branch after a write (BL-49): GitHub can take a moment to show it. */
export const VERIFY_DELAYS_MS = [0, 300, 700]

export function makeWriter({ token, fetchImpl = fetch, verifyDelaysMs = VERIFY_DELAYS_MS }) {
  const api = `https://api.github.com/repos/${OWNER}`
  const call = async (method, path, what, body, accept = 'application/vnd.github+json') => {
    const r = await fetchImpl(`${api}/${path}`, {
      method,
      headers: { Accept: accept, 'User-Agent': 'backlogkit', Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10000),
    })
    if (!r.ok) throw new WriteError(r.status, what)
    return r
  }
  const json = async (...a) => (await call(...a)).json()
  return {
    /** The repo's default branch (or `name`, BL-71) and that branch's head commit sha. */
    async head(repo, name) {
      const info = await json('GET', encodeURIComponent(repo), `${repo}`)
      if (info.archived) throw new WriteError(403, `${repo} is archived`)
      const branch = name ?? info.default_branch
      const ref = await json('GET', `${encodeURIComponent(repo)}/git/ref/heads/${encodeURIComponent(branch)}`, `${repo} branch ${branch}`)
      return { branch, sha: ref.object.sha }
    },
    /** A file's text at a commit, or null when it doesn't exist there. */
    async file(repo, path, sha) {
      try {
        return await (await call('GET', `${encodeURIComponent(repo)}/contents/${path}?ref=${sha}`, `${repo}/${path}`, undefined, 'application/vnd.github.raw+json')).text()
      } catch (e) {
        if (e instanceof WriteError && e.status === 404) return null
        throw e
      }
    },
    /** One commit with `files` ({ path: text }) on top of `parent`, then the branch moved to it (never forced). */
    async commit(repo, { branch, sha: parent }, files, message) {
      const r = encodeURIComponent(repo)
      // Any failure from here on means the move was not saved (BL-49), except the branch moving meanwhile (409/422),
      // which the caller retries from a fresh read.
      const notSaved = (e) => {
        if (e instanceof WriteError && (e.status === 409 || e.status === 422)) return e
        return new NotSavedError(e instanceof Error ? e.message : String(e), e instanceof WriteError ? e.status : 0)
      }
      let commit
      try {
        const base = await json('GET', `${r}/git/commits/${parent}`, `${repo} commit`)
        const tree = await json('POST', `${r}/git/trees`, `${repo} tree`, {
          base_tree: base.tree.sha,
          tree: Object.entries(files).map(([path, content]) => ({ path, mode: '100644', type: 'blob', content })),
        })
        commit = await json('POST', `${r}/git/commits`, `${repo} commit`, { message, tree: tree.sha, parents: [parent] })
      } catch (e) {
        throw notSaved(e)
      }
      try {
        await call('PATCH', `${r}/git/refs/heads/${encodeURIComponent(branch)}`, `${repo} branch update`, { sha: commit.sha, force: false })
      } catch (e) {
        throw notSaved(e)
      }
      // BL-49: never trust the update's answer alone. Read the branch again: it must point at the commit just made.
      let now = null
      for (const wait of verifyDelaysMs) {
        if (wait) await new Promise((res) => setTimeout(res, wait))
        try {
          now = (await json('GET', `${r}/git/ref/heads/${encodeURIComponent(branch)}`, `${repo} branch ${branch}`)).object?.sha ?? null
        } catch {
          now = null
        }
        if (now === commit.sha) return commit.sha
      }
      throw new NotSavedError(now ? `${repo} ${branch} is still at ${String(now).slice(0, 7)}` : `${repo} ${branch} could not be read again`, 0)
    },
  }
}
