// @vitest-environment jsdom
// BL-42: "Your turn" on the owner's two rows of 2026-12-08 (tests/ask-fixtures.ts).
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { OwnerContext, type MoveRequest, type Owner } from '../src/owner';
import { View } from '../src/App';
import { parseHash } from '../src/nav';
import type { Data } from '../src/types';
import { GT24_Q1, GT24_Q3, GT24_Q4, askData } from './ask-fixtures';

let data: Data;
beforeAll(async () => {
  data = await askData();
});
beforeEach(() => localStorage.clear());
afterEach(cleanup);

const NOW = new Date(2026, 11, 8, 12);
const ownerOf = (unlocked = true) => {
  const moves: MoveRequest[] = [];
  const o: Owner = { canMove: true, unlocked, move: async (r) => (moves.push(r), null), unlock: async () => null, lock: () => {}, notice: null, setNotice: () => {} };
  return { o, moves };
};
const show = (o?: Owner) => {
  const page = <View data={data} nav={parseHash('#/')} go={() => {}} now={NOW} />;
  return render(o ? <OwnerContext.Provider value={o}>{page}</OwnerContext.Provider> : page);
};
const answers = () => screen.getByTestId('turn-answer');
const run = () => screen.getByTestId('turn-run');

describe('"Answer these" (BL-42)', () => {
  it('only the item that asks something is there; BT-46 is not', () => {
    show();
    expect(answers().querySelector('h3')!.textContent).toBe('Answer these (1)');
    expect(within(answers()).getAllByTestId('stuck-card').map((c) => c.querySelector('summary .id')!.textContent)).toEqual(['GT-24']);
    expect(answers().textContent).not.toContain('BT-46');
    expect(screen.getByTestId('strip-answer').querySelector('b')!.textContent).toBe('1');
  });
  it('the row says why it is there and shows every question, word for word, one per line', () => {
    show();
    const card = within(answers()).getByTestId('stuck-card');
    expect(within(card).getByTestId('row-why').textContent).toBe('Asks you 3 things');
    expect(within(card).getAllByTestId('question').map((q) => within(q).getByTestId('blocked-note').textContent)).toEqual([GT24_Q1, GT24_Q3, GT24_Q4]);
    // The question answered earlier is not shown as open; what it waits for is still listed.
    expect(within(card).getByTestId('ask').textContent).not.toContain('should football cards hover');
    expect(within(card).getByTestId('checklist').textContent).toContain('GT-25');
  });
  it('each question has its own Answer box; Save sends that question only', async () => {
    const { o, moves } = ownerOf();
    show(o);
    const qs = within(answers()).getAllByTestId('question');
    expect(qs.map((q) => within(q).getAllByTestId('answer').length)).toEqual([1, 1, 1]);
    fireEvent.click(within(qs[1]!).getByTestId('answer'));
    expect(within(answers()).getAllByTestId('answer-form')).toHaveLength(1);
    fireEvent.change(within(qs[1]!).getByLabelText('Answer for GT-24, question 2'), { target: { value: 'No.' } });
    fireEvent.click(within(qs[1]!).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(moves).toEqual([{ action: 'answer', repo: 'gauntlet', id: 'GT-24', answer: 'No.', question: GT24_Q3 }]));
  });
  it('locked: how to answer is said once, not once per question', () => {
    show(ownerOf(false).o);
    expect(within(answers()).getAllByTestId('answer-locked').map((n) => n.textContent)).toEqual(['Unlock as owner to answer']);
  });
});

describe('"Run these" (BL-42)', () => {
  it('BT-46 is in its project\'s rows with the words to say, and every row says why it is there', () => {
    show();
    const rows = within(run()).getAllByTestId('session-row');
    expect(rows.map((r) => [r.dataset.repo, r.querySelector('.session-label')!.textContent, within(r).getByTestId('row-why').textContent])).toEqual([
      ['bettracker', 'Not in a batch yet · BT-90', 'First in this project’s plan'],
      ['bettracker', 'BT-46 alone', 'Everything it waited for is built: gauntlet GT-23'],
      ['gauntlet', 'Batch A', 'First in this project’s plan'],
    ]);
    const copy = within(rows[1]!).getByTestId('copy-message');
    expect(copy.textContent).toBe('Build BT-46.');
    expect(copy.dataset.message).toBe('Build BT-46. backlogkit says BT-46 waited only for gauntlet GT-23, and that is built now. If you read something else on main, build nothing and tell me the difference.');
  });
});
