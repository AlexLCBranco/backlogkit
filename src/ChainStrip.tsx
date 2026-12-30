// BL-87: the strip that shows how far a repo's batches got (chain.ts), on its box in "Will be built next" and on the
// Runner page: one piece per batch. A built piece opens its report; a stopped one comes with the button to go on.
import { useState } from 'react';
import { plainReportLine } from '../lib/lists.mjs';
import { CopyMessage } from './CopyButton';
import { CHAIN_WHAT, NOTHING_LEFT, type Strip } from './chain';
import { goToCard } from './runnerStop';

export function ChainStrip({ strip, named = false }: { strip: Strip; named?: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const report = strip.pieces.find((p) => p.name === open)?.report ?? null;
  return (
    <div className={`chain chain-${strip.phase}`} data-testid="chain" data-repo={strip.repo} data-who={strip.who} data-phase={strip.phase}>
      <p className="chain-line">
        <b title={strip.who === 'chat' ? CHAIN_WHAT : 'The build runner on your PC builds the Run list.'}>
          {named && `${strip.repo} · `}
          {strip.who === 'chat' ? 'Chain' : 'Runner'}:
        </b>
        {strip.pieces.map((p) => (
          <span key={p.name} className={`chain-piece chain-${p.kind}`} data-testid="chain-piece" data-kind={p.kind}>
            {p.report ? (
              <button type="button" className="chain-open" data-testid="chain-open" aria-expanded={open === p.name} title={`Read what the chat said about ${p.name}`} onClick={() => setOpen(open === p.name ? null : p.name)}>
                <b>{p.name}</b> {p.words}
              </button>
            ) : (
              <>
                <b>{p.name}</b> {p.words}
              </>
            )}
          </span>
        ))}
        {strip.goOn && <CopyMessage text={strip.goOn.label} copy={strip.goOn.copy} repo={strip.repo} testId="copy-go-on" />}
      </p>
      {report && (
        <div className="report-text chain-report" data-testid="chain-report">
          <b>{report.heading}</b>
          {'\n'}
          {report.text.split('\n').map(plainReportLine).join('\n') || 'This report has no text under its heading.'}
        </div>
      )}
      <p className="muted chain-said" data-testid="chain-said">
        {strip.said}
        {strip.phase === 'quiet' && strip.goOn && ' If its chat is closed, the button goes on from here.'}
        {strip.nothingLeft && (
          <>
            {' '}
            {NOTHING_LEFT}{' '}
            <button type="button" className="linkish" data-testid="chain-your-turn" onClick={() => goToCard('your-turn')}>
              See what waits for you
            </button>
          </>
        )}
      </p>
    </div>
  );
}
