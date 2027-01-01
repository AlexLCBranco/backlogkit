// BL-63: the Runner page (#/run): the build runner's run as one big bar with a percentage, one small bar per batch,
// and a guess of when the run ends. The runner reports only when a batch starts and ends (RUNNER_STATUS.md), so
// between reports the bars move by the clock against the guessed minutes. The page says so, and calls every guess a
// guess. News comes from the App's once-a-minute ask while the runner works (no request of its own). Maths: runProgress.ts.
import { useEffect, useId, useState } from 'react';
import type { Data } from './types';
import { cutOffSentence, endedSentence, lifeNote, lifeSentence, lineName, lineNotes, longCheckNote, longCheckSentence, runningSentence, staleSentence, when } from './runStatus';
import { runProgress, type ProgressRow } from './runProgress';
import { ChainStrip } from './ChainStrip';
import { chainStrips, runnerStrips, type Strip } from './chain';
import { StartButton } from './RunListBox';
import { CopyButton } from './CopyButton';
import { ItemsButton, ItemsPanel, useOpenItems } from './ItemsInfo';
import { INSTALL_COMMAND, START_HOW } from './pcCheck';
import { leftBehind, toldIds, type StatusLine } from '../lib/runner-status.mjs';
import { lastStop, type LastStop } from './lastStop';
import { builtSentence, goToCard, LAST_WORDS, lastWords, NO_QUESTION, runnerRowId, WHAT_HAPPENED, stopNeeds, WAITING_ANSWER } from './runnerStop';

export const RUNNER_NEVER = 'The runner has not run yet.';
export const RUNNER_HOW = 'The runner tells this page only when a batch starts and when it ends. In between, the bars move by the clock and the time guesses, not by what the chat is really doing.';
/** BL-66: a runner that also saves every 10 min while a batch builds. */
export const RUNNER_HOW_SAVES = (every: number) => `The runner tells this page when a batch starts, every ${every} min while it builds, and when it ends. In between, the bars move by the clock and the time guesses, not by what the chat is really doing.`;
export const RUNNER_COUNT_ONLY = 'This run has no time guesses, so the bar counts batches only.';
export const RUNNER_OVER = 'Over the guess is not an error: the guess was too short.';

/** The clock, moved every 15 s while `on` (no request: only the clock-driven parts move). */
function useClock(on: boolean, fixed?: Date): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (fixed || !on) return;
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, [on, fixed]);
  return fixed ?? now;
}

function Bar({ fill, kind, testId, label }: { fill: number; kind: string; testId: string; label: string }) {
  const pct = Math.round(fill * 1000) / 10;
  return (
    <div className={`runner-bar runner-bar-${kind}`} data-testid={testId} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(fill * 100)}>
      <div className="runner-bar-fill" data-testid={`${testId}-fill`} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** BL-67: under a stopped row: which IDs were not built, what waits on the owner, and the session's last words (folded). */
function StopDetails({ line, data, was }: { line: StatusLine; data: Data; was: string | null }) {
  const built = builtSentence(line);
  const needs = stopNeeds(data, line);
  const said = line.state === 'stopped' ? lastWords(line.detail) : null; // BL-84: a batch built in part can leave work on the PC too
  const left = leftBehind({ ...line.entry, ids: toldIds(line) }, line.left);
  if (!built && !said && !left && !was) return null;
  return (
    <div className="runner-stop" data-testid="runner-stop">
      {/* BL-80: what is finished on the PC but not on GitHub, with the sentence that finishes it. */}
      {left && (
        <div className="runner-stop-left" data-testid="runner-stop-left">
          <p>
            {left.text} To finish: open Claude Code in {line.entry.repo} and say <q data-testid="runner-stop-say">{left.say}</q> <CopyButton text={left.say} label={`Copy what to say in ${line.entry.repo}`} />
          </p>
          {line.left?.files?.map((f, i) => (
            <code key={i} className="run-pc-file" data-testid="runner-stop-file">{f}</code>
          ))}
          {!!line.left?.more && <span className="muted">and {line.left.more} more</span>}
        </div>
      )}
      {built && <p className="runner-stop-built" data-testid="runner-stop-built">{built}</p>}
      {needs.map((n) => (
        <p key={n.id} className="runner-stop-need" data-testid="runner-stop-need" data-id={n.id}>
          <span className="id">{n.id}</span>{' '}
          {n.question ? (
            <>
              <b>{WAITING_ANSWER}</b> <span className="runner-stop-q" data-testid="runner-stop-question">{n.question}</span>{' '}
              <a
                href="#/"
                data-testid="runner-stop-answer"
                onClick={(ev) => {
                  ev.preventDefault();
                  goToCard(n.card!);
                }}
              >
                Answer it ›
              </a>
            </>
          ) : n.report ? (
            <a href={n.report} target="_blank" rel="noreferrer" data-testid="runner-stop-report">
              {NO_QUESTION} ›
            </a>
          ) : (
            <span data-testid="runner-stop-report">{NO_QUESTION} (REPORTS.md in {line.entry.repo}).</span>
          )}
        </p>
      ))}
      {(said || was) && (
        <details className="runner-stop-words" data-testid="runner-stop-words">
          <summary>{said ? LAST_WORDS : WHAT_HAPPENED}</summary>
          {/* BL-85: what the row said while the run was going. */}
          {was && <p data-testid="runner-stop-was">{was}</p>}
          {said && <p data-testid="runner-stop-words-text">{said.text}</p>}
        </details>
      )}
    </div>
  );
}

function Row({ r, n, line, last, data, open, toggle }: { last: LastStop | null; r: ProgressRow; n: number; line: StatusLine | undefined; data: Data; open: boolean; toggle: () => void }) {
  const panelId = useId();
  const kind = r.inLine ? 'in-line' : r.over ? 'over' : last && !last.warn ? 'stopped-before' : r.kind.replace(' ', '-');
  return (
    <li id={runnerRowId(n)} className={`runner-row runner-row-${kind}`} data-testid="runner-row" data-kind={r.kind} data-over={r.over || undefined} data-in-line={r.inLine || undefined}>
      <span className="runner-mark" aria-hidden>{r.mark}</span>
      <span className="runner-name" data-testid="runner-row-name">
        {r.name}
        {line && <ItemsButton open={open} toggle={toggle} panelId={panelId} />}
      </span>
      <Bar fill={r.fill} kind={kind} testId="runner-row-bar" label={r.name} />
      <span className="runner-words" data-testid="runner-row-words" title={r.words}>{r.words}</span>
      {line && open && <ItemsPanel id={panelId} data={data} repo={line.entry.repo} ids={toldIds(line)} />}
      {/* BL-83, BL-84: the batch's items changed since the pick, or some were left out. */}
      {line && lineNotes(line).map((t) => <p key={t} className="runner-note" data-testid="runner-row-note">{t}</p>)}
      {line && (r.kind === 'stopped' || line.left) && <StopDetails line={line} data={data} was={last?.was ?? null} />}
    </li>
  );
}

/** BL-87: one strip per project: how far a chat's chain, or this run, got. */
function Strips({ title, strips }: { title: string; strips: Strip[] }) {
  if (!strips.length) return null;
  return (
    <div className="chains" data-testid="chains">
      <h3>{title}</h3>
      {strips.map((s) => <ChainStrip key={s.key} strip={s} named />)}
    </div>
  );
}
export const CHAINS_TITLE = 'Chats that build batch after batch';
export const RUN_STRIPS_TITLE = 'This run, project by project';

export function RunnerPage({ data, now: fixed }: { data: Data; now?: Date }) {
  const status = data.runnerStatus ?? null;
  const now = useClock(status?.state === 'running', fixed);
  const items = useOpenItems();
  if (!status)
    return (
      <section className="runner-page" data-testid="runner-page">
        <Strips title={CHAINS_TITLE} strips={chainStrips(data, now)} />
        <p data-testid="runner-never">{RUNNER_NEVER}</p>
        <p className="runner-start">
          {data.runnerCheck?.button ? (
            <StartButton empty={!data.runList?.entries.length} />
          ) : (
            <span className="muted" data-testid="run-start-how">
              {START_HOW} <CopyButton text={INSTALL_COMMAND} label={`Copy the setup command: ${INSTALL_COMMAND}`} />
            </span>
          )}
        </p>
      </section>
    );
  const lasts = new Map(status.lines.map((l) => [l, lastStop(data, status, l, now)])); // BL-85
  // an old stop that the runner simply tries again does not need the owner
  const needs = (l: StatusLine) => lasts.get(l)?.warn ?? true;
  const p = runProgress(status, now, (l) => lasts.get(l)?.[stopNeeds(data, l).some((n) => n.question) ? 'short' : 'text'] ?? null, needs, data);
  const said = p.phase === 'running' ? runningSentence(status, now) : p.phase === 'cut off' ? cutOffSentence(status, now) : p.phase === 'stale' ? `${staleSentence(status, now)} Last report ${when(status.updatedAt, now)}.` : `${endedSentence(status, now)} Last report ${when(status.updatedAt, now)}.`;
  const rowKey = (n: number) => `${status.startedAt}:${n}`; // a new run starts with every panel closed
  const overAny = p.rows.some((r) => r.over);
  return (
    <section className="runner-page" data-testid="runner-page" data-phase={p.phase}>
      <Strips title={CHAINS_TITLE} strips={chainStrips(data, now)} />
      <p className={`runner-said runner-said-${p.phase.replace(' ', '-')}`} data-testid="runner-said" role="status">{said}</p>
      {/* BL-66: is it working, stuck or gone: the last sign of life from the runner's 10-min saves. */}
      {p.phase === 'running' && lifeSentence(status, now) && (
        <p className="runner-life" data-testid="runner-life">
          {lifeSentence(status, now)} <span className="muted" data-testid="runner-life-note">{lifeNote(status)}</span>
        </p>
      )}
      {/* BL-90: the last report may be from before a power cut: the button stays while the run seems to be going. */}
      {p.phase === 'running' && data.runnerCheck?.button && (
        <p className="runner-start">
          <StartButton empty={!data.runList?.entries.length} again />
        </p>
      )}
      {/* BL-78: a full check that holds up the others for a long time is named. */}
      {longCheckSentence(status, now) && (
        <p className="runner-long-check" data-testid="runner-long-check">
          {longCheckSentence(status, now)} <span className="muted" data-testid="runner-long-check-note">{longCheckNote(status, now)}</span>
        </p>
      )}
      {/* BL-65: a cut-off run comes with the button that goes on; so does a run with no word for too long ("start it again"). */}
      {(p.phase === 'cut off' || p.phase === 'stale') && data.runnerCheck?.button && (
        <p className="runner-start">
          <StartButton empty={!data.runList?.entries.length} />
        </p>
      )}
      <div className="runner-whole">
        <Bar fill={p.fill} kind={(p.phase === 'ended' || p.phase === 'cut off') && p.stoppedText ? 'stopped' : 'whole'} testId="runner-bar" label="The whole run" />
        {/* BL-89: when the whole run should end (always there while it is going), or when it ended. */}
        {p.endText && <p className="runner-end" data-testid="runner-end">{p.endText}</p>}
        <p className="runner-bar-text" data-testid="runner-bar-text">{p.barText}</p>
        {/* BL-67: a stopped batch is not counted as done; this names each one, with a link to its row. */}
        {p.needsYou && (
          <p className="runner-needs-you" data-testid="runner-needs-you">
            {p.needsYou.split(': ')[0]}:{' '}
            {status.lines.map((l, n) => ({ l, n })).filter(({ l }) => l.state === 'stopped' && needs(l)).map(({ l, n }, k) => (
              <span key={n}>
                {k > 0 && ', '}
                <a
                  href={`#${runnerRowId(n)}`}
                  data-testid="runner-needs-you-link"
                  onClick={(ev) => {
                    ev.preventDefault();
                    document.getElementById(runnerRowId(n))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                >
                  {lineName(l.entry)}
                </a>
              </span>
            ))}
          </p>
        )}
        {p.stoppedText && <p className="runner-stopped" data-testid="runner-stopped">{p.stoppedText}</p>}
      </div>
      <ol className="runner-rows" data-testid="runner-rows">
        {p.rows.map((r, n) => (
          <Row key={n} r={r} n={n} line={status.lines[n]} last={lasts.get(status.lines[n]!) ?? null} data={data} open={items.open === rowKey(n)} toggle={() => items.toggle(rowKey(n))} />
        ))}
      </ol>
      <Strips title={RUN_STRIPS_TITLE} strips={runnerStrips(data, now)} />
      <p className="muted runner-how" data-testid="runner-how">
        {status.saveEveryMinutes ? RUNNER_HOW_SAVES(status.saveEveryMinutes) : RUNNER_HOW}
        {p.mode === 'count' && <> {RUNNER_COUNT_ONLY}</>}
        {overAny && <> {RUNNER_OVER}</>}
      </p>
    </section>
  );
}
