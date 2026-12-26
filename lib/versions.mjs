// BL-82: which version each of a project's two sites is on, read from the site's own version.json ("<site>/version.json",
// { "version": "1.2.3" }). Server side only (api/versions.ts). Each site is asked at most once per VERSION_TTL_MS, failed
// asks included: every request to a *.vercel.app site counts against the owner's budget.
import { makeGithub } from './github.mjs'
import { SITES, parseSites } from './sites.mjs'

export const VERSION_TTL_MS = 10 * 60_000
const VERSION = /^v?(\d+\.\d+\.\d+)$/

/** "https://a.app/calendar/" → "https://a.app/calendar/version.json" (a "?…" or "#…" is dropped). */
export function versionUrl(site) {
  const u = new URL(site)
  return `${u.origin}${u.pathname.replace(/\/+$/, '')}/version.json`
}

/** A site's version ("1.2.3"), or null when it does not answer, or answers something else. Never throws. */
export async function readVersion(site, fetchImpl = fetch) {
  try {
    const r = await fetchImpl(versionUrl(site), { headers: { Accept: 'application/json', 'User-Agent': 'backlogkit' }, signal: AbortSignal.timeout(8000) })
    if (!r.ok) return null
    return String((await r.json())?.version ?? '').match(VERSION)?.[1] ?? null
  } catch {
    return null
  }
}

/** Reads versions and keeps each site's answer for VERSION_TTL_MS; two asks at once share one request. */
export function versionReader({ fetchImpl = fetch, now = Date.now } = {}) {
  const kept = new Map()
  return (site) => {
    const old = kept.get(site)
    if (old && now() - old.at < VERSION_TTL_MS) return old.version
    const version = readVersion(site, fetchImpl)
    kept.set(site, { at: now(), version })
    return version
  }
}

/**
 * Every repo of the owner with a readable SITES.md → { "<repo>": { private, public } }: each site's version, or null when
 * it could not be read (or the site is not live yet: SITES.md says which).
 */
export async function loadVersions({ token, fetchImpl = fetch, read = versionReader({ fetchImpl }) } = {}) {
  const gh = makeGithub({ token: token || undefined, fetchImpl })
  const out = {}
  await Promise.all(
    (await gh.repos()).map(async (r) => {
      const sites = parseSites(await gh.file(r.name, SITES, r.default_branch).catch(() => null))
      if (!sites || sites.error) return
      const [mine, everyones] = await Promise.all([sites.private, sites.public].map((s) => (s ? read(s) : null)))
      out[r.name] = { private: mine, public: everyones }
    }),
  )
  return out
}
