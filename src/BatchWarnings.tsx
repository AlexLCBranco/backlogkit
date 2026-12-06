// BL-29: a batch that is too big for one chat (more than four items) or in two places in the file says so, with the
// button that fixes it (owner only; same message + Undo as BL-27). Shown on the batch heading in "Will be built next"
// and on its "Sessions to run" row. Logic: lib/moves.mjs (batchProblems, fixBatch).
import { useState } from 'react';
import { MAX_BATCH, type BatchProblem } from '../lib/moves.mjs';
import { useOwner } from './owner';

export function BatchWarnings({ repo, letter, problem }: { repo: string; letter: string; problem: BatchProblem | undefined }) {
  const o = useOwner();
  const [busy, setBusy] = useState(false);
  if (!problem) return null;
  const go = async (fix: 'split' | 'together') => {
    setBusy(true);
    await o.move({ action: 'batch-fix', repo, batch: letter, fix });
    setBusy(false);
  };
  const keep = Math.ceil(problem.count / 2);
  const how = !o.canMove
    ? 'Fix it in FEATURE_BACKLOG.md: owner moves are off on this site.'
    : !o.unlocked
      ? 'Press “Owner” at the top to fix it with one click.'
      : null;
  return (
    <div className="batch-warnings" data-testid="batch-warnings" data-no-marquee>
      {problem.tooBig && (
        <p className="batch-warning" data-testid="warn-too-big">
          ⚠ <b>Too big for one chat:</b> Batch {letter} has {problem.count} items. One chat should build 2 to {MAX_BATCH}.{' '}
          {o.unlocked && (
            <button
              type="button"
              className="move"
              data-testid="fix-split"
              disabled={busy}
              title={`Batch ${letter} keeps its first ${keep} items. The other ${problem.count - keep} get a new letter and run right after.`}
              onClick={() => void go('split')}
            >
              Split in two
            </button>
          )}
        </p>
      )}
      {problem.split && (
        <p className="batch-warning" data-testid="warn-split">
          ⚠ <b>Batch {letter} is in two places:</b> its items are not next to each other in the list.{' '}
          {o.unlocked && (
            <button type="button" className="move" data-testid="fix-together" disabled={busy} title={`Moves Batch ${letter}'s later items up, right after its first ones.`} onClick={() => void go('together')}>
              Put together
            </button>
          )}
        </p>
      )}
      {how && <p className="muted batch-warning-how">{how}</p>}
    </div>
  );
}
