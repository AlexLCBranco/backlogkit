// GET /api/versions → { versions: { "<repo>": { private, public } } }: the version each site of a two-site project is on
// (BL-82, lib/versions.mjs). Asked only by the "Public vs private" page. Kept for 10 minutes, here and at Vercel's edge,
// so each site gets one request. It takes no input: which sites are read comes from the owner's own SITES.md files.
import { loadVersions, versionReader, VERSION_TTL_MS } from '../lib/versions.mjs';

const read = versionReader({ fetchImpl: (...a: Parameters<typeof fetch>) => fetch(...a) });
let cache: { at: number; body: string } | null = null;

export async function GET(): Promise<Response> {
  const headers = { 'content-type': 'application/json', 'cache-control': `public, max-age=0, s-maxage=${VERSION_TTL_MS / 1000}` };
  if (cache && Date.now() - cache.at < VERSION_TTL_MS) return new Response(cache.body, { headers });
  const token = process.env.GITHUB_TOKEN?.trim() || undefined;
  try {
    const body = JSON.stringify({ versions: await loadVersions({ token, read }) });
    cache = { at: Date.now(), body };
    return new Response(body, { headers });
  } catch (e) {
    const msg = String(e instanceof Error ? e.message : e);
    return Response.json({ error: token ? msg.split(token).join('***') : msg }, { status: 502, headers: { 'cache-control': 'no-store' } });
  }
}
