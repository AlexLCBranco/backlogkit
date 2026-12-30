// Reads every project, live: the hand-edited projects.json (from this repo's main on GitHub) merged per repo with
// GitHub's repo list and each repo's three lists. Server side only (api/projects.ts): the token is used in request
// headers here and never put in the result. Without a token only public repos can be listed and read; projects.json
// entries GitHub doesn't show then count as unread (private, or missing), not as missing.
import { builtSummary, counts, parseBacklog, parseBuiltDays, parseDropped, parseIdeas, parseInternalIds, parseReports, parseSuiteRecord, parseUnassignedIdeas } from './lists.mjs'
import { declaredPrefix, highestNumber, writtenIds } from './list-health.mjs'
import { idPrefix } from './moves.mjs'
import { SNAPSHOT, addedToday, parseSnapshot } from './added.mjs'
import { GO_PUBLIC, parseGoPublic } from './go-public.mjs'
import { isChainLine, parseChain } from './chain.mjs'
import { SITES, parseSites } from './sites.mjs'
import { RUN_LIST, parseRunList } from './run-list.mjs'
import { RUNNER_CHECK, parseRunnerCheck } from './runner-check.mjs'
import { RUNNER_STATUS, parseRunnerStatus } from './runner-status.mjs'
import { STATE_BRANCH } from './state-branch.mjs'

export const OWNER = 'AlexLCBranco'
export const SELF = 'backlogkit'
export const FILES = { backlog: 'FEATURE_BACKLOG.md', built: 'BUILT.md', ideas: 'IDEAS.md' }
export const UNASSIGNED = 'UNASSIGNED_IDEAS.md' // ideas that fit no repo yet, in this repo (BL-7)
export const REPORTS = 'REPORTS.md' // Claude Code's end-of-run reports, newest first (BL-30)
/** How many of a repo's newest reports are sent to the page (the file grows; the page shows the newest). */
export const REPORTS_KEPT = 3
/** BL-87: a chain older than this is not shown (src/chain.ts), so its times are not asked for. */
const CHAIN_DAYS = 8
const STATUS_ORDER = { active: 0, paused: 1, retired: 2, dead: 3 }

class HttpError extends Error {
  constructor(status, what) {
    super(`${what}: HTTP ${status}${status === 401 ? ' (token rejected)' : status === 403 ? ' (no access or rate limit)' : ''}`)
    this.status = status
  }
}

/** The token's value is replaced by "***" in any text that goes out (error messages included). */
const scrub = (text, token) => (token ? String(text).split(token).join('***') : String(text))

export function makeGithub({ token, fetchImpl = fetch } = {}) {
  const headers = (accept) => ({ Accept: accept, 'User-Agent': 'backlogkit', ...(token ? { Authorization: `Bearer ${token}` } : {}) })
  const get = async (url, accept, what) => {
    const r = await fetchImpl(url, { headers: headers(accept), signal: AbortSignal.timeout(10000) })
    if (!r.ok) throw new HttpError(r.status, what)
    return r
  }
  return {
    /** Every repo of the owner (private ones only with a token that can see them). */
    async repos() {
      const all = []
      for (let page = 1; page < 20; page++) {
        const url = token
          ? `https://api.github.com/user/repos?affiliation=owner&per_page=100&page=${page}`
          : `https://api.github.com/users/${OWNER}/repos?type=owner&per_page=100&page=${page}`
        const batch = await (await get(url, 'application/vnd.github+json', 'repo list')).json()
        all.push(...batch.filter((r) => !r.owner || r.owner.login === OWNER))
        if (batch.length < 100) break
      }
      return all
    },
    /** Date of the last commit touching `path` on `ref` (ISO), or null when there is none. One API request. */
    async lastCommitDate(repo, path, ref) {
      const url = `https://api.github.com/repos/${OWNER}/${repo}/commits?path=${encodeURIComponent(path)}&per_page=1${ref ? `&sha=${encodeURIComponent(ref)}` : ''}`
      try {
        const list = await (await get(url, 'application/vnd.github+json', `${repo} commits`)).json()
        return list?.[0]?.commit?.committer?.date ?? list?.[0]?.commit?.author?.date ?? null
      } catch (e) {
        if (e instanceof HttpError && (e.status === 404 || e.status === 409)) return null // no such branch / empty repo
        throw e
      }
    },
    /** BL-87: when each line of a file was saved: line (1 = the first) → ISO time, or null. One API request; needs a token. */
    async lineTimes(repo, path, ref) {
      const query = 'query($o:String!,$r:String!,$e:String!,$p:String!){repository(owner:$o,name:$r){object(expression:$e){... on Commit{blame(path:$p){ranges{startingLine endingLine commit{committedDate}}}}}}}'
      const r = await fetchImpl('https://api.github.com/graphql', {
        method: 'POST',
        headers: { ...headers('application/json'), 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables: { o: OWNER, r: repo, e: ref || 'HEAD', p: path } }),
        signal: AbortSignal.timeout(10000),
      })
      if (!r.ok) throw new HttpError(r.status, `${repo} line times`)
      const ranges = (await r.json())?.data?.repository?.object?.blame?.ranges
      if (!Array.isArray(ranges)) throw new Error(`${repo} line times: GitHub gave none`)
      return (line) => ranges.find((x) => x.startingLine <= line && line <= x.endingLine)?.commit?.committedDate ?? null
    },
    /** A file's text, or null when it doesn't exist. Without a token: raw.githubusercontent.com (public repos; not
     *  counted against the API's 60 requests an hour). */
    async file(repo, path, ref) {
      const url = token
        ? `https://api.github.com/repos/${OWNER}/${repo}/contents/${path}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`
        : `https://raw.githubusercontent.com/${OWNER}/${repo}/${encodeURIComponent(ref || 'HEAD')}/${path}`
      try {
        return await (await get(url, 'application/vnd.github.raw+json', `${repo}/${path}`)).text()
      } catch (e) {
        if (e instanceof HttpError && e.status === 404) return null
        throw e
      }
    },
  }
}

const sortKey = (p) => [p.noFiles ? 1 : 0, STATUS_ORDER[p.status] ?? 4, -(Date.parse(p.github?.pushedAt ?? '') || 0), p.repo]
export function compareProjects(a, b) {
  const [x, y] = [sortKey(a), sortKey(b)]
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1
  return 0
}

/** Reads one repo's three lists into the project (or sets project.error with the reason). The backlog's last-change
 *  date is read next (repos with a backlog only); when that one request fails the date stays null and the reason goes to `dateErrors`. */
async function readLists(gh, project, ref, dateErrors, { token, now, chainErrors }) {
  const [backlog, built, ideas, reports, goPublic, sites] = await Promise.all([...Object.values(FILES), REPORTS, GO_PUBLIC, SITES].map((f) => gh.file(project.repo, f, ref)))
  if (backlog !== null) // only repos with a backlog cost the extra request
    project.backlogChangedAt = await gh.lastCommitDate(project.repo, FILES.backlog, ref).catch((e) => {
      dateErrors.push(`${project.repo} (${e.message})`)
      return null
    })
  // BL-87: only a repo with a chain from the last days costs one more request (when each line was saved).
  let timeOf
  if (token && parseChain(reports) && now().getTime() - Date.parse(parseChain(reports).lastOn) < CHAIN_DAYS * 86_400_000)
    timeOf = await gh.lineTimes(project.repo, REPORTS, ref).catch((e) => {
      chainErrors.push(`${project.repo} (${e.message})`)
      return undefined
    })
  project.files = { backlog: backlog !== null, built: built !== null, ideas: ideas !== null }
  project.noFiles = backlog === null && built === null && ideas === null
  try {
    project.planned = backlog === null ? [] : parseBacklog(backlog)
    project.built = built === null ? [] : parseBuiltDays(built)
    project.ideas = ideas === null ? [] : parseIdeas(ideas)
    project.suite = built === null ? null : parseSuiteRecord(built)
    // BL-37: the ID letters ("BL") from the "Item IDs are BL-1" line, else the ones its headings and built lines use most.
    project.prefix = declaredPrefix(backlog) ?? idPrefix(backlog, built)
    // BL-40: the highest number the lists name (declared prefix only) and the IDs dropped on purpose, for "in no list".
    project.highest = highestNumber(declaredPrefix(backlog), backlog, built, ideas)
    project.written = writtenIds(backlog, project.prefix) // BL-48: list health finds an item the reader skipped
    project.dropped = [...parseDropped(backlog), ...parseInternalIds(built)] // "### Internal" built lines are in the built list too
    project.reports = parseReports(reports).filter((r) => !isChainLine(r.heading)).slice(0, REPORTS_KEPT)
    project.chain = parseChain(reports, timeOf)
    project.goPublic = parseGoPublic(goPublic) // BL-47: null = the repo has no GO_PUBLIC.md
    project.sites = parseSites(sites) // BL-60: null = the repo has no SITES.md (one site)
    Object.assign(project, builtSummary(project.built, built ?? ''))
    project.counts = counts(project.planned, project.ideas)
  } catch (e) {
    throw Object.assign(new Error(e instanceof Error ? e.message : String(e)), { parse: true }) // BL-38: the parser, not GitHub
  }
}

const blank = (entry) => ({
  repo: entry.repo,
  description: entry.description ?? null,
  url: entry.url ?? null,
  status: entry.status ?? null,
  devices: entry.devices ?? null,
  twoSites: entry.twoSites === true, // BL-82: it has a private and a public site (known before its SITES.md is written)
  killedBy: entry.killedBy ?? null, // BL-44: a dead project's tombstone
  diedOn: entry.diedOn ?? null,
  inProjectsJson: !!entry.inProjectsJson,
  github: null,
  backlogChangedAt: null,
  warning: null,
  error: null,
  files: { backlog: false, built: false, ideas: false },
  noFiles: false,
  planned: [],
  built: [],
  ideas: [],
  latestVersion: null,
  latestBuiltDate: null,
  suite: null,
  reports: [],
  goPublic: null,
  sites: null,
  addedToday: null,
  prefix: null,
  highest: 0,
  dropped: [],
  written: [],
  parseError: null,
  counts: { ready: 0, held: 0, planned: 0, blocked: 0, ideas: 0 },
})

/** projects.json's text → its entries (throws with a plain reason when it's malformed). */
export function parseProjectsJson(text) {
  const data = JSON.parse(text)
  if (!Array.isArray(data?.projects)) throw new Error('projects.json has no "projects" list')
  return data.projects.filter((p) => p && typeof p.repo === 'string')
}

/**
 * BL-41: the last daily snapshot (ALL_BACKLOG.md, ALL_BUILT.md, ALL_IDEAS.md on this repo's main) and when it was
 * committed (the newest commit touching one of them). Unreadable (a file missing, or GitHub failed) → { snapshot: null }.
 */
async function readSnapshot(gh) {
  try {
    const [backlog, built, ideas] = await Promise.all(Object.values(SNAPSHOT).map((f) => gh.file(SELF, f, 'main')))
    const snapshot = parseSnapshot({ backlog, built, ideas })
    if (!snapshot) return { snapshot: null, since: null }
    const files = [SNAPSHOT.backlog, SNAPSHOT.built, ...(ideas === null ? [] : [SNAPSHOT.ideas])]
    const dates = await Promise.all(files.map((f) => gh.lastCommitDate(SELF, f, 'main').catch(() => null)))
    return { snapshot, since: dates.filter(Boolean).sort().pop() ?? null }
  } catch {
    return { snapshot: null, since: null }
  }
}

/** Everything the site shows: { generatedAt, tokenSet, owner, problems: [...], unassigned: { file, ideas }, projects: [...] }. */
export async function loadAll({ token, fetchImpl = fetch, now = () => new Date() } = {}) {
  const gh = makeGithub({ token: token || undefined, fetchImpl })
  const problems = []
  let entries = []
  try {
    const text = await gh.file(SELF, 'projects.json', 'main')
    if (text === null) problems.push('projects.json not found on main')
    else entries = parseProjectsJson(text)
  } catch (e) {
    problems.push(`projects.json not read: ${scrub(e.message, token)}`)
  }

  const unassigned = { file: false, ideas: [] }
  try {
    const text = await gh.file(SELF, UNASSIGNED, 'main')
    unassigned.file = text !== null
    unassigned.ideas = parseUnassignedIdeas(text)
  } catch (e) {
    problems.push(`${UNASSIGNED} not read: ${scrub(e.message, token)}`)
  }

  // BL-55: the run list (RUN_LIST.md here), in the same answer: no extra request for the page. BL-71: this file and the
  // two below are on the state branch, not main. No branch or no file reads as "no file".
  const runList = { file: false, entries: [], bad: [] }
  try {
    const text = await gh.file(SELF, RUN_LIST, STATE_BRANCH)
    Object.assign(runList, { file: text !== null }, parseRunList(text))
  } catch (e) {
    problems.push(`${RUN_LIST} not read: ${scrub(e.message, token)}`)
  }

  // BL-58: the runner's last check of the PC (RUNNER_CHECK.md here), in the same answer. null = no file (or none readable).
  let runnerCheck = null
  try {
    runnerCheck = parseRunnerCheck(await gh.file(SELF, RUNNER_CHECK, STATE_BRANCH))
  } catch (e) {
    problems.push(`${RUNNER_CHECK} not read: ${scrub(e.message, token)}`)
  }

  // BL-62: what the build runner last reported about its run (RUNNER_STATUS.md here). null = no file (or none readable).
  let runnerStatus = null
  try {
    runnerStatus = parseRunnerStatus(await gh.file(SELF, RUNNER_STATUS, STATE_BRANCH))
  } catch (e) {
    problems.push(`${RUNNER_STATUS} not read: ${scrub(e.message, token)}`)
  }

  let repos = null
  try {
    repos = await gh.repos()
  } catch (e) {
    problems.push(`GitHub repo list not read: ${scrub(e.message, token)}`)
  }

  const snapshotRead = readSnapshot(gh) // same round as the lists: no extra request per visitor
  const dateErrors = []
  const chainErrors = []
  const byRepo = new Map()
  for (const e of entries) byRepo.set(e.repo.toLowerCase(), blank({ ...e, inProjectsJson: true }))
  for (const r of repos ?? []) {
    const key = r.name.toLowerCase()
    if (!byRepo.has(key)) byRepo.set(key, blank({ repo: r.name }))
    const p = byRepo.get(key)
    p.repo = r.name
    p.github = { url: r.html_url, private: !!r.private, pushedAt: r.pushed_at ?? null, createdAt: r.created_at ?? null, defaultBranch: r.default_branch ?? null, archived: !!r.archived }
  }

  await Promise.all(
    [...byRepo.values()].map(async (p) => {
      if (!p.github) {
        if (!repos) p.error = 'GitHub repo list not read (see the warning at the top)'
        else if (!token) p.error = 'Unread: not public on GitHub, and no token is set (private repo, or the repo does not exist)'
        else p.warning = `No repo "${p.repo}" under ${OWNER} on GitHub (listed in projects.json)`
        return
      }
      try {
        await readLists(gh, p, p.github.defaultBranch, dateErrors, { token, now, chainErrors })
      } catch (e) {
        if (e.parse) p.parseError = e.message
        p.error = e.parse ? `Lists not understood: ${e.message}` : `Not read: ${scrub(e.message, token)}`
      }
    }),
  )

  // Ideas with a reason tag the site doesn't know (badWhy) are shown by the page itself, with their fix (BL-32).
  const { snapshot, since } = await snapshotRead
  for (const p of byRepo.values()) p.addedToday = p.github ? addedToday(p, snapshot, since) : null

  if (dateErrors.length) problems.push(`Backlog-changed dates not read (they show as a dash): ${dateErrors.sort().join(', ')}`)

  if (chainErrors.length) problems.push(`When the batches of a chain were built is not read (their times are left out): ${chainErrors.sort().map((e) => scrub(e, token)).join(', ')}`)

  return {
    generatedAt: now().toISOString(),
    tokenSet: !!token,
    owner: OWNER,
    problems,
    unassigned,
    runList,
    runnerCheck,
    runnerStatus,
    snapshot: { readable: !!snapshot, ideas: !!snapshot?.ideas, since },
    projects: [...byRepo.values()].sort(compareProjects),
  }
}
