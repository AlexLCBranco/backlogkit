// Batches (BL-25, BL-26): one Claude Code chat builds one batch (each repo's CLAUDE.md, "Batches").
//   - Only "## Ready" items have a batch. Items with the same `**Batch:** <letter>` are one batch; a Ready item with
//     no letter is a batch of its own.
//   - The top batch is the batch of the first Ready item that is not blocked: "Build the backlog." builds it.
//   - Blocked items keep their letter but are skipped.
// Pure functions; the page is in App.tsx (SessionsToRun, the "Will be built next" lane). The site only shows batches:
// it never writes a letter.
import type { Estimate, Project } from './types';

/** What a batch needs of an item. */
export interface BatchMember {
  key: string;
  id: string | null;
  batch: string | null;
  blocked: boolean;
}

export interface Batch<T extends BatchMember = BatchMember> {
  /** "batch:A", or "item:<item key>" for an item with no letter. */
  key: string;
  letter: string | null;
  /** Every item of the batch, in file order (blocked ones too). */
  items: T[];
  /** The items a chat will build: the ones that are not blocked. */
  open: T[];
  /** The batch "Build the backlog." builds. */
  top: boolean;
  /** What to type in a new Claude Code chat in that repo. */
  message: string;
}

export const BATCH_HELP = 'A batch is what one Claude Code chat builds. Open a new chat for each batch.';
export const batchKeyOf = (i: BatchMember) => (i.batch ? `batch:${i.batch}` : `item:${i.key}`);

/** "Build the backlog." for the top batch, else "Build Batch B.", else (no letter) "Build BL-7.". */
export function batchMessage(letter: string | null, firstId: string | null, top: boolean): string {
  if (top) return 'Build the backlog.';
  if (letter) return `Build Batch ${letter}.`;
  return `Build ${firstId ?? 'this item'}.`;
}

/** A project's Ready items (in file order) → its batches, in the order their first item appears. */
export function batchesOf<T extends BatchMember>(ready: T[]): Batch<T>[] {
  const by = new Map<string, T[]>();
  for (const i of ready) {
    const k = batchKeyOf(i);
    by.set(k, [...(by.get(k) ?? []), i]);
  }
  const firstOpen = ready.find((i) => !i.blocked);
  const topKey = firstOpen ? batchKeyOf(firstOpen) : null;
  return [...by].map(([key, items]) => {
    const letter = items[0]!.batch;
    const top = key === topKey;
    return { key, letter, items, open: items.filter((i) => !i.blocked), top, message: batchMessage(letter, items[0]!.id, top) };
  });
}

/** How many chats are left: batches with at least one item that is not blocked. */
export const sessionsLeft = (batches: Batch[]) => batches.filter((b) => b.open.length).length;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A batch heading's name: "Batch A · 2 items", or "No batch yet · built alone". */
export const batchName = (b: Pick<Batch, 'letter' | 'open'>) => (b.letter ? `Batch ${b.letter} · ${plural(b.open.length, 'item')}` : 'No batch yet · built alone');
/** A project's heading in "Will be built next": "5 items · 3 sessions". */
export const projectBatchLine = (batches: Batch[]) => `${plural(batches.reduce((n, b) => n + b.open.length, 0), 'item')} · ${plural(sessionsLeft(batches), 'session')}`;

/** A project's Ready items as batch members (file order). */
export function readyMembers(p: Project): (BatchMember & { short: string | null; title: string; estimate: Estimate | null; blockedText: string | null })[] {
  return p.planned
    .filter((s) => s.kind === 'ready')
    .flatMap((s) => s.items)
    .map((i, n) => ({ key: `${p.repo}:ready:${n}`, id: i.id, batch: i.batch ?? null, blocked: i.blocked, short: i.short, title: i.title, estimate: i.estimate, blockedText: i.blockedNote?.text ?? null }));
}
