// BL-37: one line on top of Home saying whether every project's lists are fine ("Lists: no problems"), or, when they
// are not, one row per problem in plain words with its fix: one click where it is safe (an item in the plan and in
// the built list → "Take it out of the plan"; an unknown idea reason → the reason picker, BL-32), else "Copy fix",
// one sentence to paste in that project's Claude Code chat. The rules: lib/list-health.mjs (shared with
// scripts/check-lists.mjs and the daily check, BL-38). Built from the lists the page already has: no extra requests.
import { useMemo, useState } from 'react';
import { allListProblems, type ListProblem } from '../lib/list-health.mjs';
import { NavLink } from './App';
import { CopyMessage } from './CopyButton';
import { ReasonSelect } from './ReasonSelect';
import { useOwner } from './owner';
import type { SortKey } from './sort';
import type { Data } from './types';

function TakeOut({ p }: { p: ListProblem }) {
  const o = useOwner();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="move"
      data-testid="fix-unplan"
      disabled={busy}
      title={`Cuts ${p.id} from ${p.repo}'s plan (FEATURE_BACKLOG.md). It stays in the built list.`}
      onClick={async () => {
        setBusy(true);
        await o.move({ action: 'unplan', repo: p.repo!, id: p.id });
        setBusy(false);
      }}
    >
      Take it out of the plan
    </button>
  );
}

function Fix({ p }: { p: ListProblem }) {
  const o = useOwner();
  if (o.unlocked && p.kind === 'both' && p.repo) return <TakeOut p={p} />;
  if (o.unlocked && p.kind === 'reason' && p.idea?.id) return <ReasonSelect bi={{ key: `${p.repo}:${p.id}`, repo: p.repo, idea: p.idea }} pick />;
  return <CopyMessage text="Copy fix" copy={p.copy} repo={p.repo ?? 'backlogkit'} />;
}

export function ListHealth({ data, sort }: { data: Data; sort: SortKey }) {
  const o = useOwner();
  const problems = useMemo(() => allListProblems(data), [data]);
  if (!problems.length)
    return (
      <p className="health health-ok" data-testid="list-health" data-no-marquee>
        ✓ Lists: no problems
      </p>
    );
  const oneClick = problems.some((p) => (p.kind === 'both' && p.repo) || (p.kind === 'reason' && p.idea?.id));
  const how = !oneClick || o.unlocked ? null : !o.canMove ? 'Owner moves are off on this site, so every fix is “Copy fix”.' : 'Press “Owner” at the top to fix some of these with one click.';
  return (
    <div className="health health-bad" role="alert" data-testid="list-health" data-no-marquee>
      <p className="health-title" data-testid="list-health-title">
        ⚠ Lists: {problems.length} {problems.length === 1 ? 'problem' : 'problems'}
      </p>
      <ul>
        {problems.map((p) => {
          const rest = p.text.slice(`${p.repo ?? 'Unassigned ideas'} ${p.id}`.length);
          return (
            <li key={`${p.repo}:${p.kind}:${p.file}:${p.id}`} className="health-row" data-testid="health-row" data-kind={p.kind}>
              <span className="health-text" data-testid="health-text">
                {p.repo ?? 'Unassigned ideas'}{' '}
                {/^[A-Z]{1,4}-\d/.test(p.id) && p.kind !== 'missing' && p.kind !== 'unread' /* an item in no list, or one not read, has no card to open */ ? (
                  <NavLink className="id" testId="health-id" to={{ page: 'board', p: [], q: p.repo ? `${p.repo} ${p.id}` : p.id, sort }}>
                    {p.id}
                  </NavLink>
                ) : (
                  p.id
                )}
                {rest}
              </span>{' '}
              <Fix p={p} />
            </li>
          );
        })}
      </ul>
      {how && <p className="muted health-how" data-testid="health-how">{how}</p>}
    </div>
  );
}
