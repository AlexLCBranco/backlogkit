// BL-46: the site writes its own name "BacklogKit"; the repo (a project in the lists) stays "backlogkit".
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APP_NAME, parseHash, titleOf } from '../src/nav';
import { batchCopy } from '../src/batches';

describe('the name BacklogKit (BL-46)', () => {
  it('every tab title starts with BacklogKit, also before the page has loaded', () => {
    expect(APP_NAME).toBe('BacklogKit');
    for (const h of ['#/', '#/projects', '#/ideas', '#/built', '#/order', '#/public', '#/graveyard']) expect(titleOf(parseHash(h))).toMatch(/^BacklogKit · /);
    expect(titleOf(parseHash('#/?q=dark'))).toBe('BacklogKit · search “dark”');
    expect(readFileSync('index.html', 'utf8')).toContain('<title>BacklogKit</title>');
  });
  it('the words to paste in a chat say "BacklogKit says"', () => {
    expect(batchCopy('A', [{ id: 'GT-14' }, { id: 'GT-21' }], true, 'GT-14')).toMatch(/^Build the backlog\. BacklogKit says the top batch is Batch A: GT-14, GT-21\./);
  });
  it('no text on screen writes the name in small letters (storage keys and the repo name aside)', () => {
    for (const f of ['src/Header.tsx', 'src/nav.ts', 'src/App.tsx', 'src/SessionsToRun.tsx', 'src/NextUp.tsx', 'src/owner.tsx']) {
      const shown = readFileSync(f, 'utf8')
        .split('\n')
        .filter((l) => !/STORAGE_KEY|^\s*(\/\/|\*|\/\*)/.test(l) && !/'backlogkit'/.test(l));
      expect(shown.filter((l) => /backlogkit/.test(l)), f).toEqual([]);
    }
  });
});
