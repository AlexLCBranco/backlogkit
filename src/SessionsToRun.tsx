// BL-33: "Your turn" on top of the home page: only what waits for the owner. "Answer these": stuck items that ask the
// owner something. "Run these" (BL-26): the Claude Code chats to open next, one row per project's top batch, then the
// projects whose planned items are all stuck. Then (BL-30) "Last sessions": what each project's last chat reported in
// its REPORTS.md, in its own box under the numbers (BL-35). Logic: batches.ts.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { NavLink, ProjectLabel } from './App';
import { CopyMessage } from './CopyButton';
import { BatchWarnings } from './BatchWarnings';
import { lastSessions, loadStarted, shortHeading, pruneStarted, REPORT_DAYS, saveStarted, sessionsPlan, startedText, type SessionReport, type SessionRow, type Started } from './batches';
import { plainReportLine } from '../lib/lists.mjs';
import type { SortKey } from './sort';
import type { Data } from './types';

export const ANSWER_HELP = 'Each one asks you something. Read the question, press Answer under it and type what you decided.';
export const RUN_HELP = 'Each row is one new Claude Code chat. Open a chat in that project, paste the text from the button, then tick “Started”.';
/** BL-45: an explaining sentence kept in the hover of an ⓘ, so it takes no room. */
export function Info({ text }: { text: string }) {
  return (
    <span className="info" title={text} aria-label={text} role="img" data-testid="info" />
  );
}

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
            {/* BL-45: on the same line, cut short when there is no room; the whole sentence is in its hover. */}
            <span className="row-why" data-testid="row-why" title={row.why}>{row.why}</span>
          </summary>
          <ul className="session-items">
            {row.items.map((i) => (
              <li key={i.id ?? i.text} data-testid="session-item">
                {i.id && <span className="id">{i.id}</span>} {i.text}
              </li>
            ))}
          </ul>
          {row.skips.length > 0 && <p className="muted session-skips">The chat skips {row.skips.join(', ')}: stuck, so they are in “Your turn” or “Waiting”.</p>}
        </details>
        {row.letter && <BatchWarnings repo={row.repo} letter={row.letter} problem={row.problem} />}
      </div>
      <CopyMessage text={row.message} copy={row.copy} repo={row.repo} />
    </li>
  );
}

/** "today", "yesterday", else "Thu 3 Dec". */
export function reportDay(date: string, now: Date = new Date()): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const day = new Date(y, m - 1, d);
  const diff = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - day.getTime()) / 86_400_000);
  if (diff === 0) return 'today';
  if (diff === 1) return 'yesterday';
  return day.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

function ReportRow({ r, sort }: { r: SessionReport; sort: SortKey }) {
  return (
    <li data-testid="report-row" data-repo={r.repo}>
      <details className="report">
        <summary>
          <ProjectLabel repo={r.repo} /> <span className="muted report-day" title={r.date}>{reportDay(r.date)}</span>
          {r.batch && <b className="session-label">Batch {r.batch}</b>}
          {r.ids.length > 0 && (
            <span className="session-ids" data-testid="report-ids">
              {r.ids.map((x, n) => (
                <span key={x.id}>
                  {n > 0 && ', '}
                  {x.built ? (
                    <NavLink to={{ page: 'board', p: [], q: x.id, sort }} className="id-link" testId="report-id-link">
                      {x.id}
                    </NavLink>
                  ) : (
                    x.id
                  )}
                </span>
              ))}
            </span>
          )}
          {r.still.length > 0 && (
            <span className="report-still" data-testid="report-still" title="These are still in the project's plan: the chat left them, or they are stuck">
              Still to build: {r.still.join(', ')}
            </span>
          )}
          {!r.batch && !r.ids.length && (
            <span className="muted report-heading" data-testid="report-heading">{shortHeading(r.heading)}</span>
          )}
        </summary>
        <div className="report-text" data-testid="report-text">
          {r.text.split('\n').map((l) => plainReportLine(l)).join('\n') || 'This report has no text under its heading.'}
        </div>
      </details>
    </li>
  );
}

/** BL-35: its own box under the number strip; one short line per project (no report text in the row). */
export function LastSessions({ data, sort, selected }: { data: Data; sort: SortKey; selected: string[] }) {
  const list = useMemo(() => lastSessions(data, sort, selected), [data, sort, selected]);
  return (
    <section className="sessions last-sessions" data-testid="last-sessions">
      <h2>
        Last sessions <span className="muted count">{list.length}</span>
      </h2>
      <p className="muted sessions-help">ⓘ What each project's last Claude Code chat said it did, from the last {REPORT_DAYS} days. Click a row to read the whole report.</p>
      {list.length ? (
        <ul className="report-list">
          {list.map((r) => (
            <ReportRow key={r.key} r={r} sort={sort} />
          ))}
        </ul>
      ) : (
        <p className="muted empty" data-testid="last-sessions-empty">No chat wrote a report in the last {REPORT_DAYS} days.</p>
      )}
    </section>
  );
}

/**
 * BL-50: what is left of "Your turn" on top of Home: one line with the counts and a link to the whole box, which sits
 * under the numbers. Nothing at all when there is nothing to answer and no chat to run.
 */
export function YourTurnLine({ data, sort, selected, answerCount }: { data: Data; sort: SortKey; selected: string[]; answerCount: number }) {
  const runs = useMemo(() => sessionsPlan(data, sort, selected).rows.length, [data, sort, selected]);
  if (!answerCount && !runs) return null;
  const parts = [answerCount && plural(answerCount, 'question') + ' for you', runs && plural(runs, 'chat') + ' to run'].filter(Boolean);
  return (
    <p className={`turn-top${answerCount ? ' has-questions' : ''}`} data-testid="your-turn-line" data-no-marquee>
      <b>Your turn:</b> <span data-testid="your-turn-counts">{parts.join(' · ')}</span>{' '}
      <button
        type="button"
        className="linkish"
        data-testid="your-turn-go"
        onClick={() => document.getElementById('your-turn')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
      >
        Show them ↓
      </button>
    </p>
  );
}

/** BL-33: `answers` is the stuck cards that ask the owner something (drawn by App.tsx), `answerCount` how many. */
export function YourTurn({ data, sort, selected, answers, answerCount }: { data: Data; sort: SortKey; selected: string[]; answers: ReactNode; answerCount: number }) {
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
    <section className="sessions your-turn" id="your-turn" data-testid="your-turn">
      <h2>Your turn</h2>
      {answerCount ? (
        <div className="turn-part" data-testid="turn-answer">
          <h3>
            Answer these <span className="muted count">({answerCount})</span><Info text={ANSWER_HELP} />
          </h3>
          {answers}
        </div>
      ) : (
        // BL-45: nothing to answer is one short line, no heading.
        <p className="turn-part turn-line" data-testid="turn-answer">
          <b>Answer these:</b>{' '}
          <span className="muted" data-testid="answers-empty">No questions for you.</span>
        </p>
      )}
      <div className="turn-part" data-testid="turn-run">
      <h3>
        Run these <span className="muted count">({plan.rows.length})</span><Info text={RUN_HELP} />
      </h3>
      {plan.rows.length ? (
        <ul className="session-list">
          {plan.rows.map((r) => (
            <Row key={r.key} row={r} started={started[r.key]} toggle={() => toggle(r)} />
          ))}
        </ul>
      ) : (
        <p className="muted empty" data-testid="sessions-empty">Nothing to run yet.</p>
      )}
      {plan.waiting.length > 0 && (
        <div className="sessions-waiting" data-testid="sessions-waiting">
          {plan.rows.length > 0 && <h4>Nothing to run yet</h4>}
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
                          Go to it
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
      </div>
    </section>
  );
}
