// BL-11: /api/move against an in-memory GitHub (repos with commits and a branch head; writes through the Git Data API).
import { LIST } from '../src/bothSites';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BACKLOG, BUILT, IDEAS } from './fixtures';

const TOKEN = 'github_pat_WRITE_SECRET_never_leaks';
const PASSWORD = 'correct horse battery staple';

type Tree = Record<string, string>;
function fakeGithub(start: Record<string, Tree>, opts: { archived?: string[]; moveHeadOnce?: string; stateBranch?: Tree } = {}) {
  // BL-49: lose = the branch update answers 200 but GitHub keeps the old head; readOnly = the token cannot write (403).
  const state = { lose: false, readOnly: false };
  let n = 0;
  const commits = new Map<string, { tree: Tree; parent: string | null; message: string }>();
  const trees = new Map<string, Tree>();
  const heads = new Map<string, string>();
  const newSha = () => `sha${++n}`;
  for (const [repo, tree] of Object.entries(start)) {
    const sha = newSha();
    commits.set(sha, { tree, parent: null, message: 'init' });
    heads.set(repo, sha);
  }
  // BL-71: backlogkit's runner-state branch, with its own history
  if (opts.stateBranch) {
    const sha = newSha();
    commits.set(sha, { tree: opts.stateBranch, parent: null, message: 'state init' });
    heads.set('backlogkit@runner-state', sha);
  }
  const calls: { method: string; url: string; auth: string }[] = [];
  let moved = false;
  const fetchImpl = async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({ method, url, auth: String((init?.headers as Record<string, string>)?.Authorization ?? '') });
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    const m = url.match(/^https:\/\/api\.github\.com\/repos\/AlexLCBranco\/([^/?]+)(\/.*)?$/);
    if (!m) return json({ message: 'bad url' }, 500);
    const repo = decodeURIComponent(m[1]!);
    const rest = m[2] ?? '';
    if (!heads.has(repo)) return json({ message: 'Not Found' }, 404);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    if (rest === '') return json({ default_branch: 'main', archived: !!opts.archived?.includes(repo) });
    if (rest === '/git/ref/heads/runner-state') {
      const sha = heads.get(`${repo}@runner-state`);
      return sha ? json({ object: { sha } }) : json({ message: 'Not Found' }, 404);
    }
    if (rest === '/git/refs/heads/runner-state' && method === 'PATCH') {
      if (body.force || commits.get(body.sha)!.parent !== heads.get(`${repo}@runner-state`)) return json({ message: 'Update is not a fast forward' }, 422);
      heads.set(`${repo}@runner-state`, body.sha);
      return json({ object: { sha: body.sha } });
    }
    if (rest === '/git/ref/heads/main') {
      const sha = heads.get(repo)!;
      if (opts.moveHeadOnce === repo && !moved) {
        // someone else pushes right after this read
        moved = true;
        const other = newSha();
        commits.set(other, { tree: { ...commits.get(sha)!.tree, 'OTHER.md': 'x' }, parent: sha, message: 'other' });
        heads.set(repo, other);
      }
      return json({ object: { sha } });
    }
    const c = rest.match(/^\/contents\/([^?]+)\?ref=(\w+)$/);
    if (c) {
      const text = commits.get(c[2]!)?.tree[c[1]!];
      return text === undefined ? new Response('Not Found', { status: 404 }) : new Response(text);
    }
    const g = rest.match(/^\/git\/commits\/(\w+)$/);
    if (g && method === 'GET') return json({ sha: g[1], tree: { sha: `tree-of-${g[1]}` } });
    if (rest === '/git/trees' && method === 'POST') {
      if (state.readOnly) return json({ message: 'Resource not accessible by personal access token' }, 403);
      const base = commits.get(String(body.base_tree).replace('tree-of-', ''))!.tree;
      const tree = { ...base };
      for (const e of body.tree) tree[e.path] = e.content;
      const sha = newSha();
      trees.set(sha, tree);
      return json({ sha }, 201);
    }
    if (rest === '/git/commits' && method === 'POST') {
      const sha = newSha();
      commits.set(sha, { tree: trees.get(body.tree)!, parent: body.parents[0], message: body.message });
      return json({ sha }, 201);
    }
    if (rest === '/git/refs/heads/main' && method === 'PATCH') {
      if (opts.archived?.includes(repo)) return json({}, 403);
      const parent = commits.get(body.sha)!.parent;
      if (body.force || parent !== heads.get(repo)) return json({ message: 'Update is not a fast forward' }, 422);
      if (!state.lose) heads.set(repo, body.sha);
      return json({ object: { sha: body.sha } });
    }
    return json({ message: 'unexpected' }, 500);
  };
  const file = (repo: string, path: string) => commits.get(heads.get(repo)!)!.tree[path];
  const log = (repo: string) => {
    const out: string[] = [];
    for (let s: string | null = heads.get(repo)!; s; s = commits.get(s)!.parent) out.push(commits.get(s)!.message);
    return out;
  };
  return { fetchImpl: fetchImpl as typeof fetch, calls, file, log, state };
}

/** fakeGithub's name for backlogkit's state branch (BL-71). */
const STATE = 'backlogkit@runner-state';
const demo = () => ({ 'FEATURE_BACKLOG.md': BACKLOG, 'BUILT.md': BUILT, 'IDEAS.md': IDEAS });
const post = (body: object, password: string | null = PASSWORD) =>
  new Request('http://x/api/move', { method: 'POST', headers: { 'content-type': 'application/json', ...(password ? { 'x-owner-password': password } : {}) }, body: JSON.stringify(body) });

describe('/api/move (BL-11)', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('GITHUB_WRITE_TOKEN', TOKEN);
    vi.stubEnv('OWNER_PASSWORD', PASSWORD);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('is off (503) unless both the password and the write token are set', async () => {
    vi.stubEnv('GITHUB_WRITE_TOKEN', '');
    const { POST, movesEnabled } = await import('../api/move');
    expect(movesEnabled()).toBe(false);
    expect((await POST(post({ action: 'check' }))).status).toBe(503);
  });

  it('refuses a missing or wrong password, and writes nothing', async () => {
    const gh = fakeGithub({ demo: demo() });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    expect((await POST(post({ action: 'ready', repo: 'demo', id: 'DM-3' }, null))).status).toBe(401);
    expect((await POST(post({ action: 'ready', repo: 'demo', id: 'DM-3' }, 'wrong'))).status).toBe(401);
    expect(gh.calls).toEqual([]);
    expect((await POST(post({ action: 'check' }))).status).toBe(200);
  });

  it('Next → Now: one commit moving the Held item to Ready, with the write token, answering the new lists', async () => {
    const gh = fakeGithub({ demo: demo() });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    const r = await POST(post({ action: 'ready', repo: 'demo', id: 'DM-3' }));
    const body = await r.json();
    expect(r.status).toBe(200);
    expect(body.updates[0].planned.find((s: { kind: string }) => s.kind === 'ready').items.map((i: { id: string }) => i.id)).toEqual(['DM-1', 'DM-2', 'DM-3']);
    expect(body.updates[0].counts).toMatchObject({ ready: 3, held: 0, ideas: 2 });
    expect(gh.file('demo', 'FEATURE_BACKLOG.md')).toMatch(/### DM-3 — Later thing\nHeld text\.\n\n## Held/);
    expect(gh.file('demo', 'BUILT.md')).toBe(BUILT); // never into Built
    expect(gh.log('demo')).toEqual(['Backlog: DM-3 Held → Ready (backlogkit one-click move)', 'init']);
    expect(gh.calls.every((c) => c.auth === `Bearer ${TOKEN}`)).toBe(true);
  });

  it('idea → Next: idea cut and added to Held in one commit, with the next free ID', async () => {
    const gh = fakeGithub({ demo: demo() });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    const body = await (await POST(post({ action: 'idea', repo: 'demo', id: 'I-1' }))).json();
    expect(body.newId).toBe('DM-6');
    expect(gh.file('demo', 'IDEAS.md')).not.toContain('I-1');
    expect(gh.file('demo', 'FEATURE_BACKLOG.md')).toMatch(/### DM-6 — Dark mode toggle\nFrom I-1 \(2026-11-01\)\n$/);
    expect(gh.log('demo')).toHaveLength(2);
    expect(body.updates[0].ideas.map((i: { id: string }) => i.id)).toEqual(['I-2']);
  });

  it('unassigned idea → a repo: added there first, then cut from UNASSIGNED_IDEAS.md here', async () => {
    const gh = fakeGithub({ demo: demo(), backlogkit: { 'UNASSIGNED_IDEAS.md': '# U\n\n- U-1 — Orphan gadget (2026-11-18)\n- U-2 — Other\n' } });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    const body = await (await POST(post({ action: 'idea', repo: 'demo', id: 'U-1', from: 'unassigned' }))).json();
    expect(body.newId).toBe('DM-6');
    expect(gh.file('demo', 'FEATURE_BACKLOG.md')).toContain('### DM-6 — Orphan gadget\nFrom U-1 (2026-11-18)\n');
    expect(gh.file('backlogkit', 'UNASSIGNED_IDEAS.md')).toBe('# U\n\n- U-2 — Other\n');
    expect(body.unassigned.map((i: { id: string }) => i.id)).toEqual(['U-2']);
  });

  it('starts again from a fresh read when the branch moved meanwhile (never forces)', async () => {
    const gh = fakeGithub({ demo: demo() }, { moveHeadOnce: 'demo' });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    expect((await POST(post({ action: 'ready', repo: 'demo', id: 'DM-3' }))).status).toBe(200);
    expect(gh.log('demo')).toEqual(['Backlog: DM-3 Held → Ready (backlogkit one-click move)', 'other', 'init']);
    expect(gh.file('demo', 'OTHER.md')).toBe('x'); // the other push is kept
  });

  it('answers plain reasons without the token: already moved, unknown repo, archived repo', async () => {
    const gh = fakeGithub({ demo: demo(), old: demo() }, { archived: ['old'] });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    const a = await POST(post({ action: 'ready', repo: 'demo', id: 'DM-1' }));
    expect(a.status).toBe(409);
    expect((await a.json()).error).toMatch(/DM-1 is not under Held/);
    const b = await (await POST(post({ action: 'ready', repo: 'nope', id: 'DM-3' }))).text();
    expect(b).toMatch(/404/);
    const c = await (await POST(post({ action: 'ready', repo: 'old', id: 'DM-3' }))).text();
    expect(c).toMatch(/archived/);
    expect((await POST(post({ action: 'ready', repo: '../x', id: 'DM-3' }))).status).toBe(409);
    for (const t of [b, c]) expect(t).not.toContain(TOKEN);
    expect(gh.log('demo')).toEqual(['init']);
  });

  it('answer: one commit replacing the Blocked note, message "backlogkit: answer <ID>" (BL-16)', async () => {
    const gh = fakeGithub({ demo: demo() });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { move } = await import('../api/move');
    const body = await move({ action: 'answer', repo: 'demo', id: 'DM-2', answer: 'Blue, please.' }, { token: TOKEN, fetchImpl: gh.fetchImpl, now: () => new Date('2026-11-19T10:00:00Z') });
    expect(gh.file('demo', 'FEATURE_BACKLOG.md')).toBe(BACKLOG.replace("Blocked: waiting for the owner's colour choice.", "**Answered (2026-11-19):** waiting for the owner's colour choice. → Blue, please."));
    expect(gh.log('demo')).toEqual(['backlogkit: answer DM-2', 'init']);
    expect(body.updates[0]!.planned![0]!.items.find((i) => i.id === 'DM-2')!.blocked).toBe(false);
    expect(gh.calls.every((c) => c.auth === `Bearer ${TOKEN}`)).toBe(true);
  });

  it('answer with a question: only that question is answered, and the message says how many are left (BL-42)', async () => {
    const backlog = '## Ready\n\n### DM-9 — Nine\nBlocked: red or blue? big or small?\n';
    const gh = fakeGithub({ demo: { ...demo(), 'FEATURE_BACKLOG.md': backlog } });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { move } = await import('../api/move');
    const opts = { token: TOKEN, fetchImpl: gh.fetchImpl, now: () => new Date('2026-12-09T10:00:00Z') };
    const one = await move({ action: 'answer', repo: 'demo', id: 'DM-9', answer: 'Blue.', question: 'red or blue?' }, opts);
    expect(one.message).toBe('Answer saved for DM-9 in demo. It still asks you 1 thing.');
    expect(gh.file('demo', 'FEATURE_BACKLOG.md')).toBe('## Ready\n\n### DM-9 — Nine\nBlocked: big or small?\n**Answered (2026-12-09):** red or blue? → Blue.\n');
    expect(one.updates[0]!.planned![0]!.items[0]!.blocked).toBe(true);
    await expect(move({ action: 'answer', repo: 'demo', id: 'DM-9', answer: 'x', question: 'red or blue?' }, opts)).rejects.toThrow('That question changed — reload');
    const two = await move({ action: 'answer', repo: 'demo', id: 'DM-9', answer: 'Big.', question: 'big or small?' }, opts);
    expect(two.message).toBe('DM-9 answered in demo');
    expect(two.updates[0]!.planned![0]!.items[0]!.blocked).toBe(false);
    expect(gh.log('demo')).toEqual(['backlogkit: answer DM-9', 'backlogkit: answer DM-9', 'init']);
  });

  it('answer: refused when already answered, empty or too long; nothing written (BL-16)', async () => {
    const gh = fakeGithub({ demo: demo() });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    const a = await POST(post({ action: 'answer', repo: 'demo', id: 'DM-1', answer: 'x' }));
    expect(a.status).toBe(409);
    expect((await a.json()).error).toBe('Already answered — reload');
    expect((await (await POST(post({ action: 'answer', repo: 'demo', id: 'DM-2', answer: '  ' }))).json()).error).toBe('Type an answer first');
    expect((await POST(post({ action: 'answer', repo: 'demo', id: 'DM-2', answer: 'x'.repeat(2001) }))).status).toBe(409);
    expect((await POST(post({ action: 'answer', repo: 'demo', id: 'DM-2', answer: 'ok' }, 'wrong'))).status).toBe(401);
    expect(gh.log('demo')).toEqual(['init']);
  });

  it('reason: one commit setting the tag, message "backlogkit: reason <ID> <why>"; unassigned ideas here (BL-17)', async () => {
    const gh = fakeGithub({ demo: demo(), backlogkit: { 'UNASSIGNED_IDEAS.md': '# U\n\n- U-1 — Orphan (2026-11-18) [why: later]\n' } });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    const a = await (await POST(post({ action: 'reason', repo: 'demo', id: 'I-1', why: 'decision' }))).json();
    expect(gh.file('demo', 'IDEAS.md')).toBe(IDEAS.replace('Dark mode toggle (2026-11-01)', 'Dark mode toggle (2026-11-01) [why: decision]'));
    expect(gh.log('demo')).toEqual(['backlogkit: reason I-1 decision', 'init']);
    expect(a.updates[0].ideas[0]).toMatchObject({ id: 'I-1', why: 'decision', text: 'Dark mode toggle' });
    const b = await (await POST(post({ action: 'reason', id: 'U-1', why: 'none', from: 'unassigned' }))).json();
    expect(gh.file('backlogkit', 'UNASSIGNED_IDEAS.md')).toBe('# U\n\n- U-1 — Orphan (2026-11-18)\n');
    expect(gh.log('backlogkit')).toEqual(['backlogkit: reason U-1 none', 'init']);
    expect(b.unassigned[0]).toMatchObject({ id: 'U-1', why: null });
    expect((await POST(post({ action: 'reason', repo: 'demo', id: 'I-1', why: 'someday' }))).status).toBe(409);
    expect((await POST(post({ action: 'reason', repo: 'demo', id: 'I-1', why: 'decision' }))).status).toBe(200); // already set: no new commit
    expect(gh.log('demo')).toHaveLength(2);
  });

  it('site-change: the words become an idea in that repo, with an Undo; a list that is not on the page is refused (BL-82)', async () => {
    const gh = fakeGithub({ demo: demo() });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    const req = { action: 'site-change', repo: 'demo', list: 'Only on the private site', line: 'The Slate', answer: 'show it to everyone' };
    const a = await (await POST(post(req))).json();
    expect(a.message).toBe("Saved in demo's ideas as I-3, for Claude chat to turn into a backlog item.");
    expect(gh.file('demo', 'IDEAS.md')).toMatch(/\n- I-3 — Public vs private, "Only on the private site": "The Slate" → show it to everyone \(\d{4}-\d\d-\d\d\)\n$/);
    expect(a.updates[0].ideas.at(-1)).toMatchObject({ id: 'I-3', why: null });
    expect(gh.file('demo', 'FEATURE_BACKLOG.md')).toBe(BACKLOG);
    const u = await (await POST(post({ action: 'undo', ...a.undo }))).json();
    expect(u.message).toBe('Undone: your words are taken out of the ideas again.');
    expect(gh.file('demo', 'IDEAS.md')).toBe(IDEAS);
    expect((await POST(post({ ...req, list: 'Somewhere' }))).status).toBe(409);
    // BL-88: every list the page names is taken.
    for (const list of Object.values(LIST)) await expect((await POST(post({ ...req, list, answer: ' ' }))).json()).resolves.toMatchObject({ error: 'Type what should change first' });
    expect((await POST(post({ ...req, answer: ' ' }))).status).toBe(409);
    expect((await POST(post(req, 'wrong'))).status).toBe(401);
    expect(gh.log('demo')).toHaveLength(3);
  });

  it('reason: a plain sentence and an Undo that puts IDEAS.md / UNASSIGNED_IDEAS.md back exactly (BL-32)', async () => {
    const bad = IDEAS.replace('Dark mode toggle (2026-11-01)', 'Dark mode toggle (2026-11-01) [why: undefined]');
    const un = '# U\n\n- U-1 — Orphan (2026-11-18) [why: someday]\n';
    const gh = fakeGithub({ demo: { ...demo(), 'IDEAS.md': bad }, backlogkit: { 'UNASSIGNED_IDEAS.md': un } });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    const a = await (await POST(post({ action: 'reason', repo: 'demo', id: 'I-1', why: 'paywall' }))).json();
    expect(a.message).toBe('I-1 now has the reason “Paywall”.');
    expect(a.updates[0].ideas[0]).toMatchObject({ id: 'I-1', why: 'paywall', badWhy: null });
    expect(a.undo).toMatchObject({ repo: 'demo' });
    const backlog = gh.file('demo', 'FEATURE_BACKLOG.md');
    const u = await (await POST(post({ action: 'undo', ...a.undo }))).json();
    expect(u.message).toBe('Undone: the idea is back as it was.');
    expect(gh.file('demo', 'IDEAS.md')).toBe(bad);
    expect(gh.file('demo', 'FEATURE_BACKLOG.md')).toBe(backlog);
    expect(u.updates[0].ideas[0]).toMatchObject({ id: 'I-1', why: null, badWhy: 'undefined' });
    expect(gh.log('demo')).toEqual(['backlogkit: undo', 'backlogkit: reason I-1 paywall', 'init']);

    const b = await (await POST(post({ action: 'reason', id: 'U-1', why: 'none', from: 'unassigned' }))).json();
    expect(b.message).toBe('U-1 has no reason now.');
    await POST(post({ action: 'undo', ...b.undo }));
    expect(gh.file('backlogkit', 'UNASSIGNED_IDEAS.md')).toBe(un);
    // Already set: no commit, so no Undo.
    await POST(post({ action: 'reason', repo: 'demo', id: 'I-1', why: 'later' }));
    const c = await (await POST(post({ action: 'reason', repo: 'demo', id: 'I-1', why: 'later' }))).json();
    expect(c.undo).toBeUndefined();
  });

  it('batch: one commit setting the letter; Undo puts the file back exactly; wrong password refused (BL-27)', async () => {
    const { MOVE_FILE: FILE } = await import('./batch-fixtures');
    const gh = fakeGithub({ demo: { 'FEATURE_BACKLOG.md': FILE } });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    expect((await POST(post({ action: 'batch', repo: 'demo', id: 'DM-1', batch: 'B' }, 'wrong'))).status).toBe(401);
    expect(gh.log('demo')).toEqual(['init']);
    const r = await POST(post({ action: 'batch', repo: 'demo', id: 'DM-1', batch: 'B' }));
    const body = await r.json();
    expect(r.status).toBe(200);
    expect(body.message).toBe('DM-1 is now in Batch B.');
    expect(gh.log('demo')).toEqual(['backlogkit: DM-1 → Batch B', 'init']);
    expect(body.updates[0].planned.find((x: { kind: string }) => x.kind === 'ready').items.map((i: { id: string }) => i.id)).toEqual(['DM-2', 'DM-3', 'DM-4', 'DM-1', 'DM-5']);
    expect(body.undo).toMatchObject({ repo: 'demo' });
    const u = await (await POST(post({ action: 'undo', ...body.undo }))).json();
    expect(u.message).toBe('Undone: the backlog is back as it was.');
    expect(gh.file('demo', 'FEATURE_BACKLOG.md')).toBe(FILE);
    expect(gh.log('demo')).toEqual(['backlogkit: undo', 'backlogkit: DM-1 → Batch B', 'init']);
    expect(u.updates[0].planned.find((x: { kind: string }) => x.kind === 'ready').items.map((i: { id: string }) => i.id)).toEqual(['DM-1', 'DM-2', 'DM-3', 'DM-4', 'DM-5']);
    // A Held item is refused in plain words, nothing written.
    const h = await POST(post({ action: 'batch', repo: 'demo', id: 'DM-6', batch: 'A' }));
    expect(h.status).toBe(409);
    expect((await h.json()).error).toMatch(/waiting for your OK/);
    expect(gh.log('demo')).toHaveLength(3);
  });

  it('batch: a 409/422 from GitHub starts again from a fresh read (BL-27)', async () => {
    const { MOVE_FILE: FILE } = await import('./batch-fixtures');
    const gh = fakeGithub({ demo: { 'FEATURE_BACKLOG.md': FILE } }, { moveHeadOnce: 'demo' });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    expect((await POST(post({ action: 'batch', repo: 'demo', id: 'DM-5', batch: 'new' }))).status).toBe(200);
    expect(gh.log('demo')).toEqual(['backlogkit: DM-5 → Batch C', 'other', 'init']);
    expect(gh.file('demo', 'OTHER.md')).toBe('x');
  });

  it('undo: when the backlog changed on GitHub since the move, says so and changes nothing (BL-27)', async () => {
    const { MOVE_FILE: FILE } = await import('./batch-fixtures');
    const gh = fakeGithub({ demo: { 'FEATURE_BACKLOG.md': FILE } });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST, CHANGED_MEANWHILE } = await import('../api/move');
    const first = await (await POST(post({ action: 'batch', repo: 'demo', id: 'DM-1', batch: 'B' }))).json();
    await POST(post({ action: 'batch', repo: 'demo', id: 'DM-2', batch: 'none' }));
    const after = gh.file('demo', 'FEATURE_BACKLOG.md');
    const r = await POST(post({ action: 'undo', ...first.undo }));
    expect(r.status).toBe(409);
    expect((await r.json()).error).toBe(CHANGED_MEANWHILE);
    expect(gh.file('demo', 'FEATURE_BACKLOG.md')).toBe(after);
    expect(gh.log('demo')).toHaveLength(3);
    expect((await POST(post({ action: 'undo', repo: 'demo', before: '../x', after: 'y' }))).status).toBe(409);
  });

  it('batch-order: one commit moving the batch, the waits warning in the message, Undo restores (BL-28)', async () => {
    const { orderFile } = await import('./batch-fixtures');
    const FILE = orderFile(['DM-1', 'DM-2', 'DM-3', 'DM-4', 'DM-7', 'DM-5']);
    const gh = fakeGithub({ demo: { 'FEATURE_BACKLOG.md': FILE } });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    expect((await POST(post({ action: 'batch-order', repo: 'demo', batch: 'B', to: 'up' }, 'wrong'))).status).toBe(401);
    const body = await (await POST(post({ action: 'batch-order', repo: 'demo', batch: 'B', to: 'up' }))).json();
    expect(body.message).toBe('Batch B runs next.\nDM-3 waits for DM-1 (Batch A). It will be skipped if Batch B runs first.');
    expect(gh.file('demo', 'FEATURE_BACKLOG.md')).toBe(orderFile(['DM-3', 'DM-4', 'DM-1', 'DM-2', 'DM-7', 'DM-5']));
    expect(gh.log('demo')).toEqual(['backlogkit: Batch B up', 'init']);
    await POST(post({ action: 'undo', ...body.undo }));
    expect(gh.file('demo', 'FEATURE_BACKLOG.md')).toBe(FILE);
    const r = await POST(post({ action: 'batch-order', repo: 'demo', batch: 'A', to: 'up' }));
    expect(r.status).toBe(409);
    expect((await r.json()).error).toBe('Batch A is already first.');
  });

  it('batch-fix: one commit splitting / putting together a batch, Undo restores (BL-29)', async () => {
    const item = (id: string, l: string) => `### ${id} — Title ${id}\n**In short:** ${id} in plain words.\n**Batch:** ${l}\nText.\n`;
    const FILE = ['## Ready\n', item('DM-1', 'B'), item('DM-2', 'A'), item('DM-3', 'B'), item('DM-4', 'B'), item('DM-5', 'B'), item('DM-6', 'B')].join('\n');
    const gh = fakeGithub({ demo: { 'FEATURE_BACKLOG.md': FILE } });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    expect((await POST(post({ action: 'batch-fix', repo: 'demo', batch: 'B', fix: 'together' }, 'wrong'))).status).toBe(401);
    const body = await (await POST(post({ action: 'batch-fix', repo: 'demo', batch: 'B', fix: 'together' }))).json();
    expect(body.message).toBe('Batch B is in one place again.');
    expect(body.updates[0].planned[0].items.map((i: { id: string }) => i.id)).toEqual(['DM-1', 'DM-3', 'DM-4', 'DM-5', 'DM-6', 'DM-2']);
    expect(gh.log('demo')).toEqual(['backlogkit: Batch B put together', 'init']);
    const split = await (await POST(post({ action: 'batch-fix', repo: 'demo', batch: 'B', fix: 'split' }))).json();
    expect(split.message).toBe('Batch B is split in two: Batch B has DM-1, DM-3, DM-4; Batch C has DM-5, DM-6.');
    await POST(post({ action: 'undo', ...split.undo }));
    await POST(post({ action: 'undo', ...body.undo }));
    expect(gh.file('demo', 'FEATURE_BACKLOG.md')).toBe(FILE);
    const r = await POST(post({ action: 'batch-fix', repo: 'demo', batch: 'A', fix: 'together' }));
    expect(r.status).toBe(409);
    expect((await r.json()).error).toBe('Batch A is already in one place.');
  });

  it('unplan: cuts an item that is also built, one commit, Undo restores; an unshipped item is refused (BL-37)', async () => {
    const BL = '# Backlog\n\nItem IDs are DM-1.\n\n## Ready\n\n### DM-1 — Shipped already\n**In short:** Done.\n\n### DM-2 — Still to do\n**In short:** Not yet.\n';
    const BU = '# Built\n\n## 2026-12-01\n- DM-1 — Shipped already (v1.0.0)\n';
    const gh = fakeGithub({ demo: { 'FEATURE_BACKLOG.md': BL, 'BUILT.md': BU } });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    const r = await POST(post({ action: 'unplan', repo: 'demo', id: 'DM-1' }));
    const body = await r.json();
    expect(r.status).toBe(200);
    expect(body.message).toBe('DM-1 is out of the plan in demo. It stays in the built list.');
    expect(gh.file('demo', 'FEATURE_BACKLOG.md')).not.toContain('### DM-1');
    expect(gh.file('demo', 'FEATURE_BACKLOG.md')).toContain('### DM-2 — Still to do');
    expect(gh.file('demo', 'BUILT.md')).toBe(BU);
    expect(gh.log('demo')).toEqual(['backlogkit: DM-1 out of the plan (it is built)', 'init']);
    expect(body.updates[0].planned[0].items.map((i: { id: string }) => i.id)).toEqual(['DM-2']);
    await POST(post({ action: 'undo', ...body.undo }));
    expect(gh.file('demo', 'FEATURE_BACKLOG.md')).toBe(BL);
    const no = await POST(post({ action: 'unplan', repo: 'demo', id: 'DM-2' }));
    expect(no.status).toBe(409);
    expect((await no.json()).error).toBe('DM-2 is not in BUILT.md, so it stays in the plan.');
    expect(gh.log('demo')).toHaveLength(3);
  });

  it('BL-49: the branch update answers ok but GitHub still has the old head → error, no lists, nothing changed', async () => {
    const { orderFile } = await import('./batch-fixtures');
    const FILE = orderFile(['DM-1', 'DM-2', 'DM-3', 'DM-4', 'DM-7', 'DM-5']);
    const gh = fakeGithub({ demo: { 'FEATURE_BACKLOG.md': FILE } });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    gh.state.lose = true;
    const r = await POST(post({ action: 'batch-order', repo: 'demo', batch: 'B', to: 'top' }));
    const body = await r.json();
    expect(r.status).toBe(409);
    expect(body.error).toMatch(/^Not saved: GitHub still has the old order\. Nothing changed\. Try again\. \(Why: demo main is still at sha1\)$/);
    expect(body.updates).toBeUndefined();
    expect(body.undo).toBeUndefined();
    expect(gh.file('demo', 'FEATURE_BACKLOG.md')).toBe(FILE);
    expect(JSON.stringify(body)).not.toContain(TOKEN);
    // the head is read again after the write (three tries, GitHub can be a moment late)
    const refReads = gh.calls.filter((c) => c.url.endsWith('/git/ref/heads/main')).length;
    expect(refReads).toBe(1 + 3);
    gh.state.lose = false;
    expect((await POST(post({ action: 'batch-order', repo: 'demo', batch: 'B', to: 'top' }))).status).toBe(200);
  });

  it('BL-49: every writing action checks the head afterwards, each with its own sentence', async () => {
    const { move, notSavedSentence } = await import('../api/move');
    const BL = BACKLOG.replace('Blocked: waiting for the owner\'s colour choice.', 'Blocked: which colour?') + '\n### DM-4 — Built one\n**In short:** Done.\n';
    const BU = BUILT + '\n## 2026-11-18\n- DM-4 — Built one (v1.4.0)\n';
    const cases: Parameters<typeof move>[0][] = [
      { action: 'ready', repo: 'demo', id: 'DM-3' },
      { action: 'idea', repo: 'demo', id: 'I-1' },
      { action: 'reason', repo: 'demo', id: 'I-1', why: 'later' },
      { action: 'answer', repo: 'demo', id: 'DM-2', answer: 'Blue' },
      { action: 'batch', repo: 'demo', id: 'DM-1', batch: 'new' },
      { action: 'unplan', repo: 'demo', id: 'DM-4' },
    ];
    for (const req of cases) {
      const gh = fakeGithub({ demo: { 'FEATURE_BACKLOG.md': BL, 'BUILT.md': BU, 'IDEAS.md': IDEAS } });
      gh.state.lose = true;
      const err = await move(req, { token: TOKEN, fetchImpl: gh.fetchImpl, verifyDelaysMs: [0] }).then(() => null, (e: Error) => e.message);
      expect(err, req.action).toContain(notSavedSentence(req));
      expect(gh.file('demo', 'FEATURE_BACKLOG.md')).toBe(BL);
      expect(gh.file('demo', 'IDEAS.md')).toBe(IDEAS);
    }
    // undo too: a move that was saved, then an Undo that GitHub does not keep
    const gh = fakeGithub({ demo: { 'FEATURE_BACKLOG.md': BL, 'BUILT.md': BU, 'IDEAS.md': IDEAS } });
    const ok = await move({ action: 'batch', repo: 'demo', id: 'DM-1', batch: 'new' }, { token: TOKEN, fetchImpl: gh.fetchImpl, verifyDelaysMs: [0] });
    const moved = gh.file('demo', 'FEATURE_BACKLOG.md');
    gh.state.lose = true;
    const err = await move({ action: 'undo', ...ok.undo! }, { token: TOKEN, fetchImpl: gh.fetchImpl, verifyDelaysMs: [0] }).then(() => null, (e: Error) => e.message);
    expect(err).toContain('Not undone: GitHub still has it as the move left it. Nothing changed. Try again.');
    expect(gh.file('demo', 'FEATURE_BACKLOG.md')).toBe(moved);
    expect(new Set(cases.map(notSavedSentence)).size).toBeGreaterThan(4);
  });

  it('BL-49: a token that cannot write (403) → the same red sentence, with the reason, and no token in it', async () => {
    const { orderFile } = await import('./batch-fixtures');
    const FILE = orderFile(['DM-1', 'DM-2', 'DM-3', 'DM-4', 'DM-7', 'DM-5']);
    const gh = fakeGithub({ demo: { 'FEATURE_BACKLOG.md': FILE } });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    gh.state.readOnly = true;
    const r = await POST(post({ action: 'batch-order', repo: 'demo', batch: 'B', to: 'up' }));
    const body = await r.json();
    expect(r.status).toBe(409);
    expect(body.error).toBe('Not saved: GitHub still has the old order. Nothing changed. Try again. (Why: demo tree: HTTP 403 (token lacks write access, or rate limit))');
    expect(body.updates).toBeUndefined();
    expect(gh.file('demo', 'FEATURE_BACKLOG.md')).toBe(FILE);
    expect(gh.calls.some((c) => c.method === 'PATCH')).toBe(false);
  });

  it('/api/projects says whether moves are on', async () => {
    const { mockGithub, projectsJson } = await import('./fixtures');
    vi.stubGlobal('fetch', mockGithub({ repos: [], files: {}, projectsJson: projectsJson([]) }).fetchImpl);
    const { GET } = await import('../api/projects');
    expect((await (await GET()).json()).canMove).toBe(true);
  });
});

describe('/api/move run-list (BL-55)', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('GITHUB_WRITE_TOKEN', TOKEN);
    vi.stubEnv('OWNER_PASSWORD', PASSWORD);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('saves RUN_LIST.md on the state branch, never on main (BL-71), in one commit, answers the list and Undo; Undo puts it back (none before the first save → empty)', async () => {
    const gh = fakeGithub({ backlogkit: { 'FEATURE_BACKLOG.md': BACKLOG } }, { stateBranch: { 'vercel.json': '{}' } });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    const a = await (await POST(post({ action: 'run-list', lines: ['- gauntlet Batch N: GT-60', '- boardkit BD-9'], note: 'gauntlet · Batch N · GT-60 is on the run list now, number 1.' }))).json();
    expect(a.message).toBe('gauntlet · Batch N · GT-60 is on the run list now, number 1.');
    expect(a.runList).toEqual([{ repo: 'gauntlet', letter: 'N', ids: ['GT-60'] }, { repo: 'boardkit', letter: null, ids: ['BD-9'] }]);
    expect(a.undo.branch).toBe('runner-state');
    expect(gh.file(STATE, 'RUN_LIST.md')).toMatch(/\n- gauntlet Batch N: GT-60\n- boardkit BD-9\n$/);
    expect(gh.file('backlogkit', 'FEATURE_BACKLOG.md')).toBe(BACKLOG);
    expect(gh.file(STATE, 'vercel.json')).toBe('{}'); // the branch keeps its "no deployments" setting
    expect(gh.log(STATE)).toEqual(['Run list: 2 batches (backlogkit)', 'state init']);
    const b = await (await POST(post({ action: 'run-list', lines: ['- boardkit BD-9', '- gauntlet Batch N: GT-60'], note: 'Moved.' }))).json();
    const u = await (await POST(post({ action: 'undo', ...b.undo }))).json();
    expect(u.message).toBe('Undone: the run list is back as it was.');
    expect(u.runList.map((e: { ids: string[] }) => e.ids[0])).toEqual(['GT-60', 'BD-9']);
    const first = await (await POST(post({ action: 'undo', ...a.undo }))).json();
    expect(first.runList).toEqual([]);
    expect(gh.file(STATE, 'RUN_LIST.md')).toContain('Nothing picked.');
    // main never moved: no save and no Undo made a commit there
    expect(gh.log('backlogkit')).toEqual(['init']);
    expect(gh.file('backlogkit', 'RUN_LIST.md')).toBeUndefined();
  });

  it('BL-81: a whole repo taken off is one commit, and its Undo puts every line back in its own place', async () => {
    const lines = ['- calendarkit Batch A: CK-1', '- gauntlet Batch N: GT-60', '- calendarkit Batch B: CK-2, CK-3', '- boardkit BD-9', '- calendarkit CK-4'];
    const gh = fakeGithub({ backlogkit: {} }, { stateBranch: { 'RUN_LIST.md': `# Run list\n\n${lines.join('\n')}\n` } });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    const before = gh.file(STATE, 'RUN_LIST.md');
    const commits = gh.log(STATE).length;
    const off = await (await POST(post({ action: 'run-list', lines: [lines[1], lines[3]], note: 'calendarkit: 3 batches taken off' }))).json();
    expect(off.runList.map((e: { repo: string }) => e.repo)).toEqual(['gauntlet', 'boardkit']);
    expect(gh.log(STATE)).toHaveLength(commits + 1);
    const back = await (await POST(post({ action: 'undo', ...off.undo }))).json();
    expect(back.runList.map((e: { ids: string[] }) => e.ids[0])).toEqual(['CK-1', 'GT-60', 'CK-2', 'BD-9', 'CK-4']);
    expect(gh.file(STATE, 'RUN_LIST.md')).toBe(before);
  });

  it('BL-71: an Undo after the list changed again is refused; an Undo naming any other branch or repo is refused; no state branch → one plain sentence', async () => {
    const gh = fakeGithub({ backlogkit: {}, demo: demo() }, { stateBranch: {} });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    const send = async (body: object) => (await (await POST(post(body))).json()) as { error?: string; undo?: object };
    const a = await send({ action: 'run-list', lines: ['- a A-1'] });
    await send({ action: 'run-list', lines: ['- a A-2'] });
    expect((await send({ action: 'undo', ...a.undo })).error).toBe('RUN_LIST.md changed on GitHub since then, so nothing was undone. Reload the page to see it as it is now.');
    expect((await send({ action: 'undo', ...a.undo, branch: 'main' })).error).toBe('Nothing to undo');
    expect((await send({ action: 'undo', ...a.undo, repo: 'demo' })).error).toBe('Nothing to undo');
    expect(gh.log(STATE)).toHaveLength(3);
    const none = fakeGithub({ backlogkit: {} });
    vi.stubGlobal('fetch', none.fetchImpl);
    expect((await send({ action: 'run-list', lines: ['- a A-1'] })).error).toMatch(/^Not saved: the place on GitHub that keeps the run list is missing\. Start the runner once/);
    expect(none.log('backlogkit')).toEqual(['init']);
  });

  it('saving the same list again makes no commit and offers no Undo; a bad line or too many are refused and nothing is written', async () => {
    const gh = fakeGithub({ backlogkit: {} }, { stateBranch: { 'RUN_LIST.md': '# Run list\n\n- a Batch A: A-1\n' } });
    vi.stubGlobal('fetch', gh.fetchImpl);
    const { POST } = await import('../api/move');
    const first = await (await POST(post({ action: 'run-list', lines: ['- a Batch A: A-1'] }))).json();
    expect(first.message).toBe('Run list saved.');
    const same = await (await POST(post({ action: 'run-list', lines: ['- a Batch A: A-1'] }))).json();
    expect(same.undo).toBeUndefined();
    expect(gh.log(STATE)).toHaveLength(2);
    const bad = await POST(post({ action: 'run-list', lines: ['- a Batch A: A-1', 'rm -rf'] }));
    expect(bad.status).toBe(409);
    expect((await bad.json()).error).toBe('Not a run list line: rm -rf');
    const many = await POST(post({ action: 'run-list', lines: Array.from({ length: 101 }, (_, n) => `- a A-${n + 1}`) }));
    expect((await many.json()).error).toBe('The run list can have at most 100 batches');
    expect(gh.log(STATE)).toHaveLength(2);
  });
});
