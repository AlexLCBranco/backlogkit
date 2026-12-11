import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { batchName, NO_BATCH_NOTE } from '../src/batches';

/**
 * BL-43: "No batch yet · built alone" read like a choice somebody made. The site now says the item is not in a batch
 * yet and gets its own session. Only the copied build text keeps "(no batch)" (the spec says it does not change).
 */
const OLD = /no batch yet|built alone|\(no batch\)|'No batch'/i;
const COPIED_TEXT = /BacklogKit says|const says = /; // batchCopy and its comment, in src/batches.ts

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));

describe('BL-43: an item nobody put in a batch says so in plain words', () => {
  it('the old words are in no file the site is built from', () => {
    const hits = [...files('src'), ...files('lib'), ...files('api'), 'index.html'].flatMap((f) =>
      readFileSync(f, 'utf8')
        .split(/\r?\n/)
        .map((line, n) => ({ line, at: `${f}:${n + 1}` }))
        .filter(({ line, at }) => OLD.test(line) && !(at.includes('batches.ts') && COPIED_TEXT.test(line)))
        .map(({ line, at }) => `${at} ${line.trim()}`),
    );
    expect(hits).toEqual([]);
  });

  it('the heading and the line under it', () => {
    expect(batchName({ letter: null, open: [] })).toBe('Not in a batch yet · gets its own session');
    expect(NO_BATCH_NOTE).toBe('Nobody picked a batch for this one. Pick one with the button on the right, or leave it and it is built by itself.');
  });
});
