// BL-26: "Sessions to run" on top of the home page: the Claude Code chats to open next, one row per project's top
// batch, then the projects whose planned items are all stuck. Logic: batches.ts.
import { useEffect, useMemo, useState } from 'react';
import { ProjectLabel } from './App';
import { CopyMessage } from './CopyButton';
import { BatchWarnings } from './BatchWarnings';
import { loadStarted, pruneStarted, saveStarted, sessionsPlan, startedText, type SessionRow, type Started } from './batches';
import type { SortKey } from './sort';
import type { Data } from './types';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

function Row({ row, started, toggle }: { row: SessionRow; started: Started[string] | undefined; toggle: () => void }) {
  return (
    <li className={`session-row${started ? ' is-started' : ''}`} data-testid="session-row" data-repo={row.repo}>
      <label className="started-tick" title="This page can't see your Claude Code chats. Tick this when you open the chat, so you know it is running.">
        <input type="checkbox" checked={!!started} onChange={toggle} data-testid="started" aria-label={`Started ${row.repo} ${row.label}`} />
        {started ? <span data-testid="started-at">{startedText(started.at)}</span> : 'Started'}
      </label>
      <div className="session-main">
        <details>
          <summary>
            <ProjectLabel repo={row.repo} /> <b className="session-label">{row.label}</b>{' '}
            <span className="muted">{plural(row.items.length, 'item')}:</span> <span className="session-ids" data-testid="session-ids">{row.items.map((i) => i.id ?? '—').join(', ')}</span>
            {row.time && (
              <span className="badge estimate" data-testid="session-time" title="Added up from the items' estimates (a guess)">
                {row.time}
              </span>
            )}
            {row.unblocks.length > 0 && (
              <span className="session-unblocks" data-testid="session-unblocks" title="When this batch is built, these can be built too">
                Unblocks: {row.unblocks.join(', ')}
              </span>
            )}
          </summary>
          <ul className="session-items">
            {row.items.map((i) => (
              <li key={i.id ?? i.text} data-testid="session-item">
                {i.id && <span className="id">{i.id}</span>} {i.text}
              </li>
            ))}
          </ul>
          {row.skips.length > 0 && <p className="muted session-skips">The chat skips {row.skips.join(', ')}: stuck, see “Stuck – needs you”.</p>}
        </details>
        {row.letter && <BatchWarnings repo={row.repo} letter={row.letter} problem={row.problem} />}
      </div>
      <CopyMessage text={row.message} repo={row.repo} />
    </li>
  );
}

export function SessionsToRun({ data, sort, selected }: { data: Data; sort: SortKey; selected: string[] }) {
  const plan = useMemo(() => sessionsPlan(data, sort, selected), [data, sort, selected]);
  const [started, setStarted] = useState<Started>(() => pruneStarted(loadStarted(), data));
  // A tick clears by itself once none of its batch's items is planned any more.
  useEffect(() => {
    const kept = pruneStarted(loadStarted(), data);
    saveStarted(kept);
    setStarted(kept);
  }, [data]);
  const toggle = (row: SessionRow) => {
    const next = { ...started };
    if (next[row.key]) delete next[row.key];
    else next[row.key] = { at: new Date().toISOString(), repo: row.repo, ids: row.ids };
    saveStarted(next);
    setStarted(next);
  };
  return (
    <section className="sessions" data-testid="sessions">
      <h2>
        Sessions to run <span className="muted count">{plan.rows.length}</span>
      </h2>
      <p className="muted sessions-help">ⓘ Each row is one new Claude Code chat. Open a chat in that project, paste the text from the button, then tick “Started”.</p>
      {plan.rows.length ? (
        <ul className="session-list">
          {plan.rows.map((r) => (
            <Row key={r.key} row={r} started={started[r.key]} toggle={() => toggle(r)} />
          ))}
        </ul>
      ) : (
        <p className="muted empty" data-testid="sessions-empty">Nothing to build.</p>
      )}
      {plan.waiting.length > 0 && (
        <div className="sessions-waiting" data-testid="sessions-waiting">
          <h3>Nothing to run yet</h3>
          <p className="muted sessions-help">Everything planned in these projects is stuck. This is what unblocks it.</p>
          <ul>
            {plan.waiting.map((w) => (
              <li key={w.repo} data-testid="waiting-project" data-repo={w.repo}>
                <ProjectLabel repo={w.repo} />
                <ul>
                  {w.reasons.map((r) => (
                    <li key={r.id ?? r.text} data-testid="waiting-reason">
                      {r.id && <span className="id">{r.id}</span>} {r.text}
                      {r.stuckCard && (
                        <button
                          type="button"
                          className="linkish"
                          data-testid="go-stuck"
                          onClick={() => document.getElementById(r.stuckCard!)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                        >
                          Go to it in Stuck
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
