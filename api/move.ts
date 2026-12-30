// POST /api/move: the one-click moves (BL-11), written straight to the repo's files on GitHub.
//   { action: "check" }                                   → is the owner password right?
//   { action: "idea", repo, id: "I-n" }                   → IDEAS.md idea → bottom of that repo's "## Held"
//   { action: "idea", repo, id: "U-n", from: "unassigned" } → UNASSIGNED_IDEAS.md (here) → bottom of repo's "## Held"
//   { action: "ready", repo, id: "XX-n" }                 → "## Held" item → bottom of "## Ready"
//   { action: "reason", repo, id: "I-n", why }            → the idea's [why: …] tag set or removed ("none") (BL-17)
//   { action: "reason", id: "U-n", why, from: "unassigned" } → the same in UNASSIGNED_IDEAS.md here
//   { action: "answer", repo, id: "XX-n", answer }        → its Blocked note → "**Answered (date):** … → answer" (BL-16)
//      with question: "<one question of the note>"     → only that question is answered; the others stay (BL-42)
//   { action: "batch", repo, id: "XX-n", batch }          → the Ready item's batch: a letter, "new" or "none" (BL-27)
//   { action: "batch-order", repo, batch, to, ready? }    → a Ready batch (letter, or the ID of a no-letter item) moved
//                                                           as one block: "top", "up" or "down" (BL-28)
//   { action: "batch-fix", repo, batch, fix }             → Batch <letter> split in two ("split") or put in one place
//                                                           ("together") (BL-29)
//   { action: "site-change", repo, list, line, answer }  → the owner's words about one line of the Public vs private page →
//                                                           a new idea at the bottom of that repo's IDEAS.md (BL-82)
//   { action: "unplan", repo, id: "XX-n" }              → an item in the plan and in BUILT.md cut from the plan (BL-37)
//   { action: "run-list", lines, note? }                  → RUN_LIST.md here, on the state branch (BL-71): these lines (lib/run-list.mjs) (BL-55)
//   { action: "undo", repo, before, after }               → FEATURE_BACKLOG.md back as it was at commit `before`, only
//                                                           when it is still exactly as the move at `after` left it
// Batch moves answer `undo` ({ repo, before, after }): what the page sends back when the owner presses Undo.
// Only the owner: every request needs the header x-owner-password matching the Vercel env var OWNER_PASSWORD. Writes
// use GITHUB_WRITE_TOKEN (fine-grained, Contents: read and write on the owner's repos); the read-only GITHUB_TOKEN of
// /api/projects is never used here. Without both env vars moves are off (503) and the site shows no buttons.
// Answers the changed repos' parsed lists, so the page updates without waiting for /api/projects' cache.
import { createHash, timingSafeEqual } from 'node:crypto';
import { FILES, SELF, UNASSIGNED } from '../lib/github.mjs';
import { makeWriter, NotSavedError, WriteError, type Head } from '../lib/github-write.mjs';
import { ID_RE, MoveError, addSiteChange, answerBlocked, cutIdea, cutPlanned, fixBatch, heldToReady, ideaToHeld, orderBatch, setBatch, setWhy } from '../lib/moves.mjs';
import { counts, parseBacklog, parseIdeas } from '../lib/lists.mjs';
import { movesEnabled } from '../lib/moves-env.mjs';
import { RUN_LIST, RUN_LIST_MAX, parseRunList, parseRunListLine, runListText, type RunEntry } from '../lib/run-list.mjs';
import { STATE_BRANCH } from '../lib/state-branch.mjs';

const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;
const TRIES = 3;
export const FAIL_DELAY_MS = 400;

export { movesEnabled };

const digest = (s: string) => createHash('sha256').update(s).digest();
export function passwordOk(given: string | null): boolean {
  const want = process.env.OWNER_PASSWORD?.trim();
  if (!want || !given) return false;
  return timingSafeEqual(digest(given), digest(want));
}

const reply = (status: number, body: object) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export interface MoveRequest {
  action: 'check' | 'idea' | 'ready' | 'answer' | 'reason' | 'batch' | 'batch-order' | 'batch-fix' | 'unplan' | 'site-change' | 'run-list' | 'undo';
  repo?: string;
  id?: string;
  from?: 'unassigned';
  answer?: string;
  /** BL-42: the one question of the Blocked note this answer is for, word for word. */
  question?: string;
  why?: string;
  batch?: string;
  to?: 'top' | 'up' | 'down';
  /** batch-order (BL-31): IDs that are blocked but ready to go again (the site knows; the repo alone does not). */
  ready?: string[];
  fix?: 'split' | 'together';
  /** site-change (BL-82): which list of the page, and the line of it, word for word. */
  list?: string;
  line?: string;
  before?: string;
  after?: string;
  /** undo of a run-list save: the state branch (BL-71). */
  branch?: string;
  /** run-list (BL-55): the whole new list, one RUN_LIST.md line each, in order. */
  lines?: string[];
  /** run-list: the one plain sentence the page shows once it is saved. */
  note?: string;
}
/** What Undo sends back: the commit before the move and the move's own commit. branch: BL-71, only for the run list (the state branch). */
export interface UndoRef { repo: string; before: string; after: string; branch?: string }
const SHA_RE = /^[0-9A-Za-z]{1,64}$/;
export const MAX_ANSWER = 2000;
/** BL-82, BL-88: the lists of the Public vs private page (src/bothSites.ts, LIST). */
const SITE_LISTS = ['Only on the private site', 'Only on the public site', 'Different on each site', 'Planned for one site only'];
export interface RepoUpdate { repo: string; planned?: ReturnType<typeof parseBacklog>; ideas?: ReturnType<typeof parseIdeas>; counts?: ReturnType<typeof counts> }
export interface MoveAnswer { ok: true; message: string; newId?: string; updates: RepoUpdate[]; unassigned?: ReturnType<typeof parseIdeas>; runList?: RunEntry[]; undo?: UndoRef; warnings?: string[] }
/** The reason names the page shows (src/board.ts, WHY_GROUPS), for the message after a reason is set. */
const WHY_LABELS: Record<string, string> = { decision: 'Needs your decision', waiting: 'Waiting on something', paywall: 'Paywall', 'too-big': 'Too big, needs splitting', later: 'Not important yet', never: 'Maybe never' };
export const CHANGED_MEANWHILE = 'FEATURE_BACKLOG.md changed on GitHub since then, so nothing was undone. Reload the page to see it as it is now.';

/** Reads, edits and commits; when the branch moved meanwhile (GitHub answers 409/422) it starts again from a fresh read. */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (i >= TRIES || !(status === 409 || status === 422)) throw e;
    }
  }
}

/** BL-49: what the page says when a write did not reach GitHub, worded per action. Nothing on the page changes. */
export function notSavedSentence(req: Pick<MoveRequest, 'action'>): string {
  const what: Record<string, string> = {
    'batch-order': 'the old order',
    batch: 'the old batches',
    'batch-fix': 'the old batches',
    unplan: 'the old plan',
    'site-change': 'the ideas without your words',
    'run-list': 'the old run list',
    ready: 'the old plan',
    answer: 'the question without your answer',
    reason: 'the old reason',
    idea: 'the idea where it was',
  };
  if (req.action === 'undo') return 'Not undone: GitHub still has it as the move left it. Nothing changed. Try again.';
  return `Not saved: GitHub still has ${what[req.action] ?? 'the old lists'}. Nothing changed. Try again.`;
}

type MoveOpts = { token: string; fetchImpl?: typeof fetch; now?: () => Date; verifyDelaysMs?: number[] };

/** Runs one move. A write GitHub did not keep (BL-49) answers one plain sentence and no lists, so the page stays as it was. */
export async function move(req: MoveRequest, opts: MoveOpts): Promise<MoveAnswer> {
  try {
    return await runMove(req, opts);
  } catch (e) {
    const lost = e instanceof NotSavedError || (e instanceof WriteError && (e.status === 409 || e.status === 422));
    if (!lost) throw e;
    throw new MoveError(`${notSavedSentence(req)} (Why: ${e instanceof NotSavedError ? e.reason : e.message})`);
  }
}

async function runMove(req: MoveRequest, { token, fetchImpl = fetch, now = () => new Date(), verifyDelaysMs }: MoveOpts): Promise<MoveAnswer> {
  const { action, id, from } = req;
  if (!['idea', 'ready', 'answer', 'reason', 'batch', 'batch-order', 'batch-fix', 'unplan', 'site-change', 'run-list', 'undo'].includes(action)) throw new MoveError('Unknown action');
  if (action === 'run-list') return saveRunList(req, makeWriter({ token, fetchImpl, verifyDelaysMs }));
  const repo = action === 'reason' && from === 'unassigned' ? SELF : req.repo;
  if (!repo || !REPO_RE.test(repo)) throw new MoveError('No valid repo given');
  const gh = makeWriter({ token, fetchImpl, verifyDelaysMs });
  const projectUpdate = (r: string, backlog: string | null, ideas: string | null): RepoUpdate => {
    const planned = parseBacklog(backlog ?? '');
    const list = parseIdeas(ideas ?? '');
    return { repo: r, planned, ideas: list, counts: counts(planned, list) };
  };

  if (action === 'undo') {
    const { before, after } = req;
    if (!before || !after || !SHA_RE.test(before) || !SHA_RE.test(after)) throw new MoveError('Nothing to undo');
    if (req.branch !== undefined) {
      if (req.branch !== STATE_BRANCH || repo !== SELF) throw new MoveError('Nothing to undo');
      return undoRunList(before, after, gh);
    }
    // The files a move can change (BL-32: a reason edits IDEAS.md, or UNASSIGNED_IDEAS.md here). Each one the move
    // changed goes back, but only while it is still as the move left it.
    const paths = [FILES.backlog, FILES.ideas, ...(repo === SELF ? [UNASSIGNED] : [])];
    return withRetry(async () => {
      const head = await gh.head(repo);
      const read = (sha: string) => Promise.all(paths.map((p) => gh.file(repo, p, sha)));
      const [now, left, old] = await Promise.all([read(head.sha), read(after), read(before)]);
      let changed = paths.map((_, n) => n).filter((n) => left[n] !== old[n]);
      if (!changed.length) changed = [0]; // nothing differs: the backlog, as before BL-32
      for (const n of changed) {
        if (now[n] === null || now[n] !== left[n]) throw new MoveError(n === 0 ? CHANGED_MEANWHILE : `${paths[n]} changed on GitHub since then, so nothing was undone. Reload the page to see it as it is now.`);
        if (old[n] === null) throw new MoveError(`The old ${paths[n]} could not be read, so nothing was undone.`);
      }
      const files = Object.fromEntries(changed.map((n) => [paths[n]!, old[n]!]));
      await gh.commit(repo, head, files, 'backlogkit: undo');
      const after_ = paths.map((_, n) => (changed.includes(n) ? old[n]! : now[n]!));
      const took = !changed.includes(0) && parseIdeas(old[1] ?? '').length < parseIdeas(now[1] ?? '').length; // BL-82: a saved "change this"
      const answer: MoveAnswer = {
        ok: true,
        message: changed.includes(0) ? 'Undone: the backlog is back as it was.' : took ? 'Undone: your words are taken out of the ideas again.' : 'Undone: the idea is back as it was.',
        updates: [projectUpdate(repo, after_[0] ?? null, after_[1] ?? null)],
      };
      if (repo === SELF && changed.includes(2)) answer.unassigned = parseIdeas(after_[2] ?? '');
      return answer;
    });
  }

  if (action === 'batch-order') {
    const batch = String(req.batch ?? '');
    const to = req.to as 'top' | 'up' | 'down';
    return withRetry(async () => {
      const head = await gh.head(repo);
      const [backlog, ideas] = await Promise.all([gh.file(repo, FILES.backlog, head.sha), gh.file(repo, FILES.ideas, head.sha)]);
      const out = orderBatch({ backlog, batch, to, ready: Array.isArray(req.ready) ? req.ready.filter((x) => ID_RE.test(String(x))).slice(0, 200) : [] });
      const after = await gh.commit(repo, head, { [FILES.backlog]: out.backlog }, `backlogkit: ${/^[A-Za-z]$/.test(batch) ? `Batch ${batch.toUpperCase()}` : batch} ${to}`);
      const message = [out.message, ...out.warnings].join('\n');
      return { ok: true, message, warnings: out.warnings, updates: [projectUpdate(repo, out.backlog, ideas)], undo: { repo, before: head.sha, after } };
    });
  }

  if (action === 'batch-fix') {
    const batch = String(req.batch ?? '');
    const fix = req.fix as 'split' | 'together';
    return withRetry(async () => {
      const head = await gh.head(repo);
      const [backlog, ideas] = await Promise.all([gh.file(repo, FILES.backlog, head.sha), gh.file(repo, FILES.ideas, head.sha)]);
      const out = fixBatch({ backlog, batch, fix });
      const after = await gh.commit(repo, head, { [FILES.backlog]: out.backlog }, `backlogkit: Batch ${batch.toUpperCase()} ${fix === 'split' ? 'split in two' : 'put together'}`);
      return { ok: true, message: out.message, updates: [projectUpdate(repo, out.backlog, ideas)], undo: { repo, before: head.sha, after } };
    });
  }

  if (action === 'site-change') {
    const words = typeof req.answer === 'string' ? req.answer : '';
    const [list, line] = [String(req.list ?? ''), String(req.line ?? '')];
    if (!SITE_LISTS.includes(list)) throw new MoveError('No list of the Public vs private page given');
    if (words.length > MAX_ANSWER || line.length > MAX_ANSWER) throw new MoveError(`At most ${MAX_ANSWER} characters`);
    const date = now().toISOString().slice(0, 10);
    return withRetry(async () => {
      const head = await gh.head(repo);
      const [backlog, built, ideas] = await Promise.all([gh.file(repo, FILES.backlog, head.sha), gh.file(repo, FILES.built, head.sha), gh.file(repo, FILES.ideas, head.sha)]);
      const out = addSiteChange({ ideasText: ideas, backlog, built, repo, list, line, words, date });
      const after = await gh.commit(repo, head, { [FILES.ideas]: out.ideas }, `backlogkit: ${out.id} (Public vs private)`);
      const answer: MoveAnswer = { ok: true, message: `Saved in ${repo}'s ideas as ${out.id}, for Claude chat to turn into a backlog item.`, newId: out.id, updates: [projectUpdate(repo, backlog, out.ideas)] };
      if (ideas !== null) answer.undo = { repo, before: head.sha, after }; // a file that was not there cannot go back
      return answer;
    });
  }

  if (!id || !ID_RE.test(id)) throw new MoveError('No valid ID given');

  if (action === 'batch') {
    const batch = String(req.batch ?? '');
    return withRetry(async () => {
      const head = await gh.head(repo);
      const [backlog, ideas] = await Promise.all([gh.file(repo, FILES.backlog, head.sha), gh.file(repo, FILES.ideas, head.sha)]);
      const out = setBatch({ backlog, id, batch });
      const after = await gh.commit(repo, head, { [FILES.backlog]: out.backlog }, `backlogkit: ${id} → ${out.letter ? `Batch ${out.letter}` : 'not in a batch'}`);
      return { ok: true, message: out.message, updates: [projectUpdate(repo, out.backlog, ideas)], undo: { repo, before: head.sha, after } };
    });
  }

  if (action === 'unplan') {
    return withRetry(async () => {
      const head = await gh.head(repo);
      const [backlog, built, ideas] = await Promise.all([gh.file(repo, FILES.backlog, head.sha), gh.file(repo, FILES.built, head.sha), gh.file(repo, FILES.ideas, head.sha)]);
      const out = cutPlanned({ backlog, built, id });
      const after = await gh.commit(repo, head, { [FILES.backlog]: out.backlog }, `backlogkit: ${id} out of the plan (it is built)`);
      return { ok: true, message: `${id} is out of the plan in ${repo}. It stays in the built list.`, updates: [projectUpdate(repo, out.backlog, ideas)], undo: { repo, before: head.sha, after } };
    });
  }

  if (action === 'reason') {
    const why = String(req.why ?? '');
    const unassigned = from === 'unassigned';
    if (unassigned !== id.startsWith('U-')) throw new MoveError(unassigned ? 'Unassigned ideas have U IDs' : 'Repo ideas have I IDs');
    const path = unassigned ? UNASSIGNED : FILES.ideas;
    return withRetry(async () => {
      const head = await gh.head(repo);
      const text = await gh.file(repo, path, head.sha);
      if (text === null) throw new MoveError(`${repo} has no ${path}`);
      const out = setWhy(text, id, why);
      const after = out.changed ? await gh.commit(repo, head, { [path]: out.ideas }, `backlogkit: reason ${id} ${why}`) : null;
      const list = parseIdeas(out.ideas);
      // BL-32: one plain sentence, with Undo when something changed.
      const label = WHY_LABELS[why];
      const message = why === 'none' ? `${id} has no reason now.` : label ? `${id} now has the reason “${label}”.` : `${id}: reason ${why}`;
      const answer: MoveAnswer = { ok: true, message, updates: unassigned ? [] : [{ repo, ideas: list }] };
      if (after) answer.undo = { repo, before: head.sha, after };
      if (unassigned) answer.unassigned = list;
      return answer;
    });
  }

  if (action === 'answer') {
    const answer = typeof req.answer === 'string' ? req.answer : '';
    if (!answer.trim()) throw new MoveError('Type an answer first');
    if (answer.length > MAX_ANSWER) throw new MoveError(`Answers are at most ${MAX_ANSWER} characters`);
    const date = now().toISOString().slice(0, 10);
    return withRetry(async () => {
      const head = await gh.head(repo);
      const [backlog, ideas] = await Promise.all([gh.file(repo, FILES.backlog, head.sha), gh.file(repo, FILES.ideas, head.sha)]);
      const out = answerBlocked({ backlog, id, answer, date, question: typeof req.question === 'string' ? req.question : undefined });
      await gh.commit(repo, head, { [FILES.backlog]: out.backlog }, `backlogkit: answer ${id}`);
      const message = out.left ? `Answer saved for ${id} in ${repo}. It still asks you ${out.left} ${out.left === 1 ? 'thing' : 'things'}.` : `${id} answered in ${repo}`;
      return { ok: true, message, updates: [projectUpdate(repo, out.backlog, ideas)] };
    });
  }

  if (action === 'ready') {
    return withRetry(async () => {
      const head = await gh.head(repo);
      const [backlog, ideas] = await Promise.all([gh.file(repo, FILES.backlog, head.sha), gh.file(repo, FILES.ideas, head.sha)]);
      const out = heldToReady({ backlog, id });
      await gh.commit(repo, head, { [FILES.backlog]: out.backlog }, `Backlog: ${id} Held → Ready (backlogkit one-click move)`);
      return { ok: true, message: `${id} moved to Now (Ready) in ${repo}`, updates: [projectUpdate(repo, out.backlog, ideas)] };
    });
  }

  const unassigned = from === 'unassigned';
  if (unassigned !== id.startsWith('U-')) throw new MoveError(unassigned ? 'Unassigned ideas have U IDs' : 'Repo ideas have I IDs');
  const source = { repo: unassigned ? SELF : repo, path: unassigned ? UNASSIGNED : FILES.ideas };
  const sameRepo = source.repo.toLowerCase() === repo.toLowerCase();

  // Target repo first: read its backlog, built list and (same repo) the idea's file at one commit.
  let srcHead: Head | null = null;
  const result = await withRetry(async () => {
    const targetHead = await gh.head(repo);
    const [backlog, built, ideasFile] = await Promise.all([
      gh.file(repo, FILES.backlog, targetHead.sha),
      gh.file(repo, FILES.built, targetHead.sha),
      gh.file(repo, FILES.ideas, targetHead.sha),
    ]);
    let ideasText = sameRepo ? (source.path === FILES.ideas ? ideasFile : await gh.file(repo, source.path, targetHead.sha)) : null;
    if (!sameRepo) {
      srcHead = await gh.head(source.repo);
      ideasText = await gh.file(source.repo, source.path, srcHead.sha);
    }
    if (ideasText === null) throw new MoveError(`${source.repo} has no ${source.path}`);
    const out = ideaToHeld({ ideasText, ideaId: id, backlog, built });
    const message = `Backlog: ${id} → ${out.id} (Held) (backlogkit one-click move)`;
    const files: Record<string, string> = { [FILES.backlog]: out.backlog };
    if (sameRepo) files[source.path] = out.ideas;
    await gh.commit(repo, targetHead, files, message);
    return { out, message, ideasFile: sameRepo && source.path === FILES.ideas ? out.ideas : ideasFile };
  });

  const answer: MoveAnswer = {
    ok: true,
    message: `${id} added to Next (Held) in ${repo} as ${result.out.id}`,
    newId: result.out.id,
    updates: [projectUpdate(repo, result.out.backlog, result.ideasFile)],
  };
  if (unassigned && sameRepo) answer.unassigned = parseIdeas(result.out.ideas);
  if (!sameRepo) {
    // Second repo (UNASSIGNED_IDEAS.md here): the idea is already in the target's Held, so a failure now leaves it in
    // both places, never in neither. Say so plainly.
    try {
      await withRetry(async () => {
        const head = srcHead ?? (await gh.head(source.repo));
        srcHead = null; // a retry reads again
        const text = await gh.file(source.repo, source.path, head.sha);
        if (text === null) throw new MoveError(`${source.repo} has no ${source.path}`);
        const cut = cutIdea(text, id).ideas;
        await gh.commit(source.repo, head, { [source.path]: cut }, `Ideas: ${id} → ${repo} ${result.out.id} (backlogkit one-click move)`);
        answer.unassigned = parseIdeas(cut);
      });
    } catch (e) {
      throw new MoveError(`${id} was added to ${repo} as ${result.out.id}, but could not be removed from ${source.path}: ${e instanceof Error ? e.message : e}. Remove it by hand.`);
    }
  }
  return answer;
}

export const MAX_NOTE = 300;

/** BL-71: the state branch's head. Vercel creates no deployment for a commit there. */
async function stateHead(gh: ReturnType<typeof makeWriter>): Promise<Head> {
  try {
    return await gh.head(SELF, STATE_BRANCH);
  } catch (e) {
    if (e instanceof WriteError && e.status === 404) throw new MoveError('Not saved: the place on GitHub that keeps the run list is missing. Start the runner once: it makes it again. Then try again.');
    throw e;
  }
}

/** Puts RUN_LIST.md back as it was before a save (before the first save there was none: it goes back to empty). */
async function undoRunList(before: string, after: string, gh: ReturnType<typeof makeWriter>): Promise<MoveAnswer> {
  return withRetry(async () => {
    const head = await stateHead(gh);
    const [now, left, old] = await Promise.all([head.sha, after, before].map((sha) => gh.file(SELF, RUN_LIST, sha)));
    if (left === null) throw new MoveError('Nothing to undo');
    if (now !== left) throw new MoveError(`${RUN_LIST} changed on GitHub since then, so nothing was undone. Reload the page to see it as it is now.`);
    const text = old ?? runListText([]);
    if (text !== now) await gh.commit(SELF, head, { [RUN_LIST]: text }, 'backlogkit: undo');
    return { ok: true, message: 'Undone: the run list is back as it was.', updates: [], runList: parseRunList(text).entries };
  });
}

/** BL-55: the run list, saved as RUN_LIST.md on this repo's state branch (BL-71). The page sends the whole new list (already cleaned). */
async function saveRunList(req: MoveRequest, gh: ReturnType<typeof makeWriter>): Promise<MoveAnswer> {
  if (!Array.isArray(req.lines)) throw new MoveError('No run list given');
  if (req.lines.length > RUN_LIST_MAX) throw new MoveError(`The run list can have at most ${RUN_LIST_MAX} batches`);
  for (const line of req.lines)
    if (typeof line !== 'string' || !parseRunListLine(line)) throw new MoveError(`Not a run list line: ${String(line).slice(0, 120)}`);
  const text = runListText(parseRunList(req.lines.join('\n')).entries); // an entry twice is kept once
  const note = typeof req.note === 'string' && req.note.trim() ? req.note.trim().slice(0, MAX_NOTE) : 'Run list saved.';
  return withRetry(async () => {
    const head = await stateHead(gh);
    const old = await gh.file(SELF, RUN_LIST, head.sha);
    const list = parseRunList(text).entries;
    if (old === text) return { ok: true, message: note, updates: [], runList: list };
    const after = await gh.commit(SELF, head, { [RUN_LIST]: text }, `Run list: ${list.length} ${list.length === 1 ? 'batch' : 'batches'} (backlogkit)`);
    return { ok: true, message: note, updates: [], runList: list, undo: { repo: SELF, before: head.sha, after, branch: STATE_BRANCH } };
  });
}

export async function POST(request: Request): Promise<Response> {
  const token = process.env.GITHUB_WRITE_TOKEN?.trim();
  if (!movesEnabled() || !token) return reply(503, { error: 'Moves are off: OWNER_PASSWORD and GITHUB_WRITE_TOKEN must both be set in Vercel' });
  if (!passwordOk(request.headers.get('x-owner-password'))) {
    await new Promise((r) => setTimeout(r, FAIL_DELAY_MS)); // slows down guessing
    return reply(401, { error: 'Wrong owner password' });
  }
  let req: MoveRequest;
  try {
    req = (await request.json()) as MoveRequest;
  } catch {
    return reply(400, { error: 'Body must be JSON' });
  }
  if (req?.action === 'check') return reply(200, { ok: true });
  const scrub = (s: string) => s.split(token).join('***');
  try {
    return reply(200, await move(req, { token }));
  } catch (e) {
    const msg = scrub(String(e instanceof Error ? e.message : e));
    return reply(e instanceof MoveError ? 409 : 502, { error: msg });
  }
}
