// BL-63: the Runner page (#/run): the build runner's run as one big bar with a percentage, one small bar per batch,
// and a guess of when the run ends. The runner reports only when a batch starts and ends (RUNNER_STATUS.md), so
// between reports the bars move by the clock against the guessed minutes. The page says so, and calls every guess a
// guess. News comes from the App's once-a-minute ask while the runner works (no request of its own). Maths: runProgress.ts.
import { useEffect, useState } from 'react';
import type { Data } from './types';
import { cutOffSentence, endedSentence, lifeNote, lifeSentence, runningSentence, staleSentence, when } from './runStatus';
import { runProgress, type ProgressRow } from './runProgress';
import { StartButton } from './RunListBox';
import { CopyButton } from './CopyButton';
import { INSTALL_COMMAND, START_HOW } from './pcCheck';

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

function Row({ r }: { r: ProgressRow }) {
  const kind = r.over ? 'over' : r.kind.replace(' ', '-');
  return (
    <li className={`runner-row runner-row-${kind}`} data-testid="runner-row" data-kind={r.kind} data-over={r.over || undefined}>
      <span className="runner-mark" aria-hidden>{r.mark}</span>
      <span className="runner-name" data-testid="runner-row-name">{r.name}</span>
      <Bar fill={r.fill} kind={kind} testId="runner-row-bar" label={r.name} />
      <span className="runner-words" data-testid="runner-row-words">{r.words}</span>
    </li>
  );
}

export function RunnerPage({ data, now: fixed }: { data: Data; now?: Date }) {
  const status = data.runnerStatus ?? null;
  const now = useClock(status?.state === 'running', fixed);
  if (!status)
    return (
      <section className="runner-page" data-testid="runner-page">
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
  const p = runProgress(status, now);
  const said = p.phase === 'running' ? runningSentence(status, now) : p.phase === 'cut off' ? cutOffSentence(status, now) : p.phase === 'stale' ? `${staleSentence(status, now)} Last report ${when(status.updatedAt, now)}.` : `${endedSentence(status, now)} Last report ${when(status.updatedAt, now)}.`;
  const overAny = p.rows.some((r) => r.over);
  return (
    <section className="runner-page" data-testid="runner-page" data-phase={p.phase}>
      <p className={`runner-said runner-said-${p.phase.replace(' ', '-')}`} data-testid="runner-said" role="status">{said}</p>
      {/* BL-66: is it working, stuck or gone: the last sign of life from the runner's 10-min saves. */}
      {p.phase === 'running' && lifeSentence(status, now) && (
        <p className="runner-life" data-testid="runner-life">
          {lifeSentence(status, now)} <span className="muted" data-testid="runner-life-note">{lifeNote(status)}</span>
        </p>
      )}
      {/* BL-65: a cut-off run comes with the button that goes on. */}
      {p.phase === 'cut off' && data.runnerCheck?.button && (
        <p className="runner-start">
          <StartButton empty={!data.runList?.entries.length} />
        </p>
      )}
      <div className="runner-whole">
        <Bar fill={p.fill} kind={(p.phase === 'ended' || p.phase === 'cut off') && p.stoppedText ? 'stopped' : 'whole'} testId="runner-bar" label="The whole run" />
        <p className="runner-bar-text" data-testid="runner-bar-text">{p.barText}</p>
        {p.leftText && <p className="runner-left" data-testid="runner-left">{p.leftText}</p>}
        {p.stoppedText && <p className="runner-stopped" data-testid="runner-stopped">{p.stoppedText}</p>}
      </div>
      <ol className="runner-rows" data-testid="runner-rows">
        {p.rows.map((r, n) => (
          <Row key={n} r={r} />
        ))}
      </ol>
      <p className="muted runner-how" data-testid="runner-how">
        {status.saveEveryMinutes ? RUNNER_HOW_SAVES(status.saveEveryMinutes) : RUNNER_HOW}
        {p.mode === 'count' && <> {RUNNER_COUNT_ONLY}</>}
        {overAny && <> {RUNNER_OVER}</>}
      </p>
    </section>
  );
}
