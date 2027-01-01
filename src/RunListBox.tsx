// BL-55: the Run list box on top of "Will be built next", and the "Add to run list" button on each batch. The owner
// picks batches here; the build runner on the PC builds exactly those, in this order. Every change saves the whole
// list at once (RUN_LIST.md, api/move.ts "run-list"), shows one plain sentence with Undo, and needs no reload.
// Logic: runList.ts.
import { createContext, useContext, useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { useOwner, type UndoRef } from './owner';
import { Info } from './SessionsToRun';
import { CopyButton } from './CopyButton';
import { ItemsButton, ItemsPanel, useOpenItems } from './ItemsInfo';
import { CHECK_COMMAND, INSTALL_COMMAND, PC_NOT_LIVE, START_AGAIN, START_ASKED, START_EMPTY, START_HOW, START_LINK, START_ONLY_HERE, pcLines } from './pcCheck';
import type { Data } from './types';
import type { SortKey } from './sort';
import { codeIndex } from './waits';
import type { RunEntry } from '../lib/run-list.mjs';
import { RUN_EDITS_LATER, RUN_HIDDEN_KEY, cutOffSentence, endedSentence, lifeNote, lifeSentence, lineMark, runPhase, runningSentence, staleSentence, type LineMark } from './runStatus';
import { lastStop, type LastStop } from './lastStop';
import { goToCard, LAST_WORDS, lastWords, WHAT_HAPPENED } from './runnerStop';
import type { StatusLine } from '../lib/runner-status.mjs';
import { runEntryKey } from '../lib/run-list.mjs';
import {
  NOT_ON_RUN_LIST,
  RUN_CANT_PROMISE,
  RUN_CANT_SEE,
  RUN_START,
  SELF_REFUSAL,
  addAll,
  addEntries,
  addEntry,
  addProblem,
  batchOfEntry,
  byRepo,
  cantBeBuilt,
  cantOffSentence,
  cleanList,
  entryLabel,
  entryOf,
  hasEntry,
  moveEntry,
  projectBatches,
  removeEntries,
  removeEntry,
  repoOffSentence,
  runEntryView,
  runListLines,
  runNowSentence,
  type RunEntryView,
  insertAfter,
  leftOut,
  placeAfter,
  unlockerName,
  willUnstick,
} from './runList';

export const RUN_HELP_TEXT = 'The runner on your PC builds these batches, top to bottom, one new Claude Code chat each. It builds nothing that is not on this list.';

interface RunListCtx {
  data: Data;
  sort: SortKey;
  list: RunEntry[];
  /** Saves this whole list; `say` is the sentence shown once it is saved. */
  save: (next: RunEntry[], say: string) => Promise<void>;
  /** BL-81: takes these lines off in one save; `say` then stays under the chips, with Undo, until the list changes again. */
  takeOff: (keys: ReadonlySet<string>, say: string) => Promise<void>;
  off: TakenOff | null;
  undoOff: () => Promise<void>;
  busy: boolean;
  /** BL-73: the line whose "i" panel is open (its key). */
  items: ReturnType<typeof useOpenItems>;
}
/** sig: the list right after it was taken off; the line goes away as soon as the list is anything else. */
interface TakenOff { say: string; undo: UndoRef | null; sig: string }
const Ctx = createContext<RunListCtx | null>(null);

const nth = (n: number) => `number ${n}`;

/** Gives the box and the batch buttons the list and a way to save it. */
export function RunListProvider({ data, sort, children }: { data: Data; sort: SortKey; children: ReactNode }) {
  const o = useOwner();
  const [busy, setBusy] = useState(false);
  const items = useOpenItems();
  const list = data.runList?.entries ?? [];
  const [off, setOff] = useState<TakenOff | null>(null);
  const sig = runListLines(list).join('\n');
  useEffect(() => {
    if (off && off.sig !== sig) setOff(null);
  }, [off, sig]);
  const save = async (next: RunEntry[], say: string, sticky = false) => {
    const clean = cleanList(data, next);
    const left = next.filter((e) => !hasEntry(clean, e)).map((e) => runEntryView(data, e)).filter((v) => v.state === 'built');
    const note = left.length ? `${say} Built, so off the list: ${left.map((v) => v.label).join('; ')}.` : say;
    setBusy(true);
    await o.move({ action: 'run-list', lines: runListLines(clean), note }, (a) => sticky && setOff({ say, undo: a.undo ?? null, sig: runListLines(a.runList ?? clean).join('\n') }));
    setBusy(false);
  };
  const takeOff = (keys: ReadonlySet<string>, say: string) => {
    items.close();
    return save(removeEntries(list, keys), say, true);
  };
  const undoOff = async () => {
    if (!off?.undo) return;
    setBusy(true);
    await o.move({ action: 'undo', ...off.undo });
    setBusy(false);
  };
  return <Ctx.Provider value={{ data, sort, list, save, takeOff, off, undoOff, busy, items }}>{children}</Ctx.Provider>;
}

const useRunList = () => useContext(Ctx);

function StateBadge({ v, after }: { v: RunEntryView; after?: number }) {
  if (v.state === 'ready') return null;
  // BL-61: stuck now, but a line above it builds what it waits for (the runner reads main again before each line).
  if (v.state === 'blocked' && after)
    return (
      <span className="run-state run-later" data-testid="run-state" title={v.why ?? ''}>
        ⏳ stuck now; free once line {after} is built
      </span>
    );
  if (v.state === 'built')
    return (
      <span className="run-state run-built" data-testid="run-state" title={v.version ? `Built in v${v.version}` : undefined}>
        built ✓{v.version && <span className="run-ver"> (v{v.version})</span>}
      </span>
    );
  return (
    <span className="run-state run-problem" data-testid="run-state" title={v.why ?? ''}>
      ⚠ {v.why}
    </span>
  );
}

/** The Run list box. Everyone sees the list; the buttons are the owner's (unlocked). */
export function RunListBox() {
  const ctx = useRunList();
  const o = useOwner();
  const panelId = useId();
  const views = useMemo(() => {
    if (!ctx) return [];
    const index = codeIndex(ctx.data);
    return ctx.list.map((e) => runEntryView(ctx.data, e, index));
  }, [ctx]);
  const unstick = useMemo(() => (ctx ? willUnstick(ctx.data, ctx.list, ctx.sort) : { items: [], more: 0 }), [ctx]);
  const folds = useRunListFolds(unstick);
  const [hidden, setHidden] = useState<string | null>(() => {
    try {
      return localStorage.getItem(RUN_HIDDEN_KEY);
    } catch {
      return null;
    }
  });
  const [lit, setLit] = useState<string | null>(null); // BL-81: the repo whose lines are lit
  if (!ctx) return null;
  const { list, save, takeOff, off, undoOff, busy, data, sort, items } = ctx;
  // BL-73: moving a line closes the open "i" panel.
  const move = (v: RunEntryView, by: -1 | 1, place: number) => {
    items.close();
    void save(moveEntry(list, v.key, by), `${v.label} is ${nth(place)} on the run list now.`);
  };
  const can = o.unlocked;
  // BL-62: the runner's last report about its run (RUNNER_STATUS.md). An ended run's report can be hidden in this browser.
  const status = data.runnerStatus ?? null;
  const phase = status ? runPhase(status) : null;
  const shown = status && !(phase === 'ended' && hidden === status.startedAt) ? status : null;
  const running = phase === 'running';
  const markOf = (e: RunEntry): LineMark | null => (shown ? lineMark(shown, e) : null);
  // BL-85: a stop of a run that has ended: when it was, and what happens next.
  const stopOf = (e: RunEntry) => {
    const line = shown?.lines.find((x) => runEntryKey(x.entry) === runEntryKey(e));
    const last = shown && line ? lastStop(data, shown, line) : null;
    return last && line ? { last, line } : null;
  };
  const hide = () => {
    if (!status) return;
    setHidden(status.startedAt);
    try {
      localStorage.setItem(RUN_HIDDEN_KEY, status.startedAt);
    } catch {
      // storage blocked: hidden until the page is reloaded
    }
  };
  // BL-61: a stuck line whose blocker a line above it builds: the line that frees it.
  const freedBy = new Map(unstick.items.filter((u) => !u.warn).map((u) => [u.ownKey, u.line]));
  // BL-62: while the runner works, the line it builds and the ones it has done can not be moved or removed.
  const lockedBy = (e: RunEntry): LineMark | null => {
    const m = running ? markOf(e) : null;
    return m && (m.building || m.done) ? m : null;
  };
  // BL-81: one chip per repo, and the lines that can't be built (never a line the runner holds).
  const chips = byRepo(views).map((g) => {
    const free = g.items.filter((v) => !lockedBy(v.entry));
    // a built line leaves the list with any save, so it does not "stay"
    return { ...g, free, stay: g.items.filter((v) => lockedBy(v.entry) && v.state !== 'built').length };
  });
  // An old stop counts only when it needs the owner before it can be built: one the runner tries again stays on the list.
  const stopped = new Set(views.filter((v) => {
    const last = stopOf(v.entry)?.last;
    return last ? last.warn && !last.again : markOf(v.entry)?.mark === '■';
  }).map((v) => v.key));
  const cant = cantBeBuilt(views, stopped).filter((v) => !lockedBy(v.entry));
  const keysOf = (vs: RunEntryView[]) => new Set(vs.map((v) => v.key));
  const more = addAll(data, list, sort);
  const added = more.length - list.length;
  // BL-61: a greyed button says why it is grey (the title sits on a wrapper: a disabled button shows no tooltip in every browser).
  const addAllWhy = added ? 'Put every batch below that can be built on the list, top to bottom as the page shows them' : busy ? 'Saving the list…' : 'Grey because every batch that can be built is on the list already. Open “Can be built, not in the list” to check.';
  const addAllButton = (
    <span className="run-add-all-wrap" title={addAllWhy} data-testid="run-add-all-why">
    <button
      type="button"
      className="move"
      data-testid="run-add-all"
      disabled={busy || added === 0}
      title={addAllWhy}
      onClick={() => void save(more, `Added ${added} ${added === 1 ? 'batch' : 'batches'} to the run list.`)}
    >
      Add every batch that can be built
    </button>
    </span>
  );
  return (
    <section className="run-list" data-testid="run-list" data-no-marquee>
      <div className="run-head">
        <h3>
          Run list <span className="muted count">({list.length})</span>
          <Info text={RUN_HELP_TEXT} />
        </h3>
        {can && list.length > 0 && (
          <span className="run-actions">
            {addAllButton}
            <button type="button" className="move" data-testid="run-clear" disabled={busy} title="Take everything off the run list. Nothing leaves the plan." onClick={() => void save([], 'The run list is empty now.')}>
              Clear
            </button>
            {cant.length > 0 && (
              <button type="button" className="move" data-testid="run-cant" disabled={busy} title={`Built already, not in the plan any more, or stopped and waiting for you: ${cant.map((v) => v.label).join('; ')}`} onClick={() => void takeOff(keysOf(cant), cantOffSentence(cant.length))}>
                Take off the {cant.length} that can't be built
              </button>
            )}
          </span>
        )}
        {folds.heads}
      </div>
      {/* BL-81: the sentence and the chips share a row when they fit, so the top batch box stays on the first screen (BL-45 / BL-50). */}
      <div className="run-now-row">
      {/* BL-57: what a double-click would build now, from the same views as the entries below. */}
      {running && status ? (
        // BL-62: while the runner reports it is working, its words replace "If you start the runner now…".
        <p className="run-now run-working" data-testid="run-working" title="The runner's last report, not live">
          <span data-testid="run-status">{runningSentence(status)}</span>{' '}
          {/* BL-66: what is being built, for how long, and when Claude last did a step (from the runner's 10-min saves). */}
          {lifeSentence(status) && (
            <span className="run-life" data-testid="run-life">
              {lifeSentence(status)} <span className="muted" data-testid="run-life-note">{lifeNote(status)}</span>
            </span>
          )}{' '}
          <SeeBars />
          {/* BL-90: the report may be from before a power cut: the button stays. A second start does nothing (the run lock, BL-59). */}
          {data.runnerCheck?.button && <StartButton empty={!list.length} again />}
        </p>
      ) : (
      <p className={`run-now${views.some((v) => v.state === 'ready' || freedBy.has(v.key)) ? '' : ' run-now-none'}`}>
        <span data-testid="run-now">{runNowSentence(views, new Set(freedBy.keys()))}</span>
        {can && !list.length && addAllButton}
        {/* BL-59: only when the runner's check says the button is set up on the PC. */}
        {data.runnerCheck?.button && <StartButton empty={!list.length} />}
      </p>
      )}
      {/* BL-81: a whole repo off the list in one click; its name lights its lines. */}
      {(chips.length > 0 || off) && (
        <div className="run-chips" data-testid="run-chips">
          {chips.map((c) => {
            const on = lit === c.repo.toLowerCase();
            const n = c.free.length;
            const why = n ? `Take ${n === 1 ? 'the 1 batch' : `all ${n} batches`} of ${c.repo} off the run list. ${n === 1 ? 'It stays' : 'They stay'} in the plan.` : 'The runner is building these now or has done them in this run';
            return (
              <span key={c.repo.toLowerCase()} className={`run-chip${on ? ' is-on' : ''}`} data-testid="run-chip" data-repo={c.repo}>
                <button type="button" className="run-chip-name" data-testid="run-chip-name" aria-pressed={on} title={on ? 'Click again to stop showing its lines' : `Show which lines are ${c.repo}'s`} onClick={() => setLit(on ? null : c.repo.toLowerCase())}>
                  {c.repo} {c.items.length}
                </button>
                {can && (
                  <button type="button" className="run-chip-off" data-testid="run-chip-off" disabled={busy || !n} aria-label={why} title={why} onClick={() => {
                    if (on) setLit(null);
                    void takeOff(keysOf(c.free), repoOffSentence(c.repo, n, c.stay));
                  }}>
                    ✕
                  </button>
                )}
              </span>
            );
          })}
          {off && (
            <span className="run-taken-off" data-testid="run-taken-off" role="status">
              {off.say}
              {can && off.undo && (
                <>
                  {' · '}
                  <button type="button" className="linkish" data-testid="run-taken-off-undo" disabled={busy} title="Put them back where each one was" onClick={() => void undoOff()}>
                    Undo
                  </button>
                </>
              )}
            </span>
          )}
        </div>
      )}
      </div>
      {views.length > 0 && (
        <ol className="run-entries">
          {views.map((v, n) => {
            const m = lockedBy(v.entry);
            const stop = stopOf(v.entry);
            const locked = !!m;
            const isLit = lit === v.entry.repo.toLowerCase();
            const lockedWhy = m?.building ? 'The runner is building this one now' : 'The runner has done this one in this run';
            return (
            <li key={v.key} className={`run-entry run-is-${v.state}${isLit ? ' run-is-lit' : ''}`} data-testid="run-entry" data-lit={isLit || undefined} data-key={v.key}>
              <span className="run-label" data-testid="run-label">{v.label}</span>
              <ItemsButton open={items.open === v.key} toggle={() => items.toggle(v.key)} panelId={panelId} />
              <StateBadge v={v} after={freedBy.get(v.key)} />
              {stop ? <OldStop {...stop} /> : <RunMark m={markOf(v.entry)} stale={phase === 'stale'} />}
              {can && (
                <span className="run-buttons">
                  <button type="button" className="move arrow" data-testid="run-up" disabled={busy || n === 0 || locked} aria-label={`Move ${v.label} up`} title={locked ? lockedWhy : n === 0 ? 'It is built first already' : 'Build it one place sooner'} onClick={() => move(v, -1, n)}>
                    ▲
                  </button>
                  <button type="button" className="move arrow" data-testid="run-down" disabled={busy || n === views.length - 1 || locked} aria-label={`Move ${v.label} down`} title={locked ? lockedWhy : n === views.length - 1 ? 'It is built last already' : 'Build it one place later'} onClick={() => move(v, 1, n + 2)}>
                    ▼
                  </button>
                  <button type="button" className="move" data-testid="run-remove" disabled={busy || locked} title={locked ? lockedWhy : 'Take it off the run list. It stays in the plan.'} onClick={() => {
                    if (items.open === v.key) items.close();
                    void save(removeEntry(list, v.key), `${v.label} is off the run list. It stays in the plan.`);
                  }}>
                    Remove
                  </button>
                </span>
              )}
              {/* BL-68: the saved line's IDs (one may be built since) and the ones a session builds now. */}
              {items.open === v.key && <ItemsPanel id={panelId} data={data} repo={v.entry.repo} ids={[...v.entry.ids, ...v.ids]} />}
            </li>
            );
          })}
        </ol>
      )}
      {folds.bodies}
      <p className="run-next">
        {running ? (
          <span className="muted" data-testid="run-edits-later">{RUN_EDITS_LATER}</span>
        ) : (
          <>
            <span data-testid="run-start">{RUN_START}</span>{' '}
            {/* BL-62: what the runner last reported replaces "can't see"; never called live. */}
            {phase === 'stale' && status ? (
              <span className="run-stale" data-testid="run-status" role="status">{staleSentence(status)}</span>
            ) : phase === 'cut off' && status ? (
              // BL-65: the last run was cut off; the Start button above goes on from there.
              <span className="run-stale run-cut-off" data-testid="run-status" role="status">{cutOffSentence(status)}</span>
            ) : shown && phase === 'ended' ? (
              <span className="run-ended" data-testid="run-status">
                {endedSentence(shown)}{' '}
                <button type="button" className="linkish run-hide" data-testid="run-hide" title="Hide this until the next run starts" onClick={hide}>
                  Hide
                </button>
              </span>
            ) : (
              <span className="muted run-cant-see" data-testid="run-cant-see">{RUN_CANT_SEE}</span>
            )}{' '}
            <SeeBars />
          </>
        )}
        {!data.runnerCheck?.button && (
          <span className="run-start-how" data-testid="run-start-how">
            {' '}
            {START_HOW} <CopyButton text={INSTALL_COMMAND} label={`Copy the setup command: ${INSTALL_COMMAND}`} />
          </span>
        )}
      </p>
      {/* BL-58: the runner's last check of the PC, for the repos on the list now, on the same row (BL-45 / BL-50: the batch boxes stay on the first screen). */}
      <div className="run-foot">
        <span className="muted run-cant-promise" data-testid="run-cant-promise">{RUN_CANT_PROMISE}</span>
        <PcCheck />
      </div>

    </section>
  );
}

/** BL-63: the link to the Runner page's bars. */
function SeeBars() {
  return (
    <a className="run-see-bars" href="#/run" data-testid="run-see-bars" title="The Runner page: the run as bars with percentages and a guess of when it ends">
      See the bars ›
    </a>
  );
}

/** BL-62: one list line's mark from the runner's last report: ✓ built, ▶ building now, ■ stopped, – skipped. */
function RunMark({ m, stale }: { m: LineMark | null; stale: boolean }) {
  if (!m) return null;
  const text = stale && m.building ? 'building at the last report' : m.text;
  const kind = m.inLine && !stale ? 'in-line' : m.building ? 'building' : m.mark === '✓' ? 'built' : m.mark === '■' ? 'stopped' : m.mark === '✗' ? 'cut-off' : 'skipped';
  return (
    <span className={`run-mark run-mark-${kind}`} data-testid="run-mark" data-mark={kind} title={m.title || text}>
      {m.mark} {text}
    </span>
  );
}

/** BL-85: the mark of a batch that stopped in the last run; a click opens what happened then. */
function OldStop({ last, line }: { last: LastStop; line: StatusLine }) {
  const said = lastWords(line.detail);
  return (
    <>
      <details className="run-old-stop" data-testid="run-old-stop">
        <summary title={`Click to see: ${said ? LAST_WORDS : WHAT_HAPPENED}`}>
          <span className={`run-mark ${last.warn ? 'run-mark-stopped' : 'run-mark-stopped-before'}`} data-testid="run-mark" data-mark="stopped">
            ■ {last.text}
          </span>
        </summary>
        <p data-testid="run-old-stop-was">{last.was}</p>
        {said && (
          <p data-testid="run-old-stop-words">
            {LAST_WORDS}: {said.text}
          </p>
        )}
      </details>
      {last.asks.map((a) => (
        <button key={a.id} type="button" className="linkish run-old-stop-answer" data-testid="run-old-stop-answer" title={`Go to ${a.id} under “Answer these”`} onClick={() => goToCard(a.card)}>
          Answer {last.asks.length > 1 ? a.id : 'it'} ›
        </button>
      ))}
    </>
  );
}

/** BL-59: "Start the runner": a plain link to the PC's link type (the browser asks Open? first). Greyed out on an empty list.
 * again (BL-90): the smaller one shown while a run seems to be going. */
export function StartButton({ empty, again = false }: { empty: boolean; again?: boolean }) {
  const [asked, setAsked] = useState(false);
  const look = `move run-start-btn${again ? ' run-start-again' : ''}`;
  if (empty)
    return (
      <>
        <button type="button" className={look} data-testid="run-start-button" disabled title={START_EMPTY}>
          Start the runner
        </button>
        <span className="muted run-start-note" data-testid="run-start-note">{START_EMPTY}</span>
      </>
    );
  return (
    <>
      <a className={look} data-testid="run-start-button" href={START_LINK} title={START_ONLY_HERE} onClick={() => setAsked(true)}>
        Start the runner
      </a>
      <span className="muted run-start-note" data-testid="run-start-note" role="status">{asked ? START_ASKED : again ? START_AGAIN : START_ONLY_HERE}</span>
    </>
  );
}

/** BL-58: whether the PC is ready, from the runner's last check; a warning comes with the check command to copy. */
function PcCheck() {
  const ctx = useRunList();
  if (!ctx) return null;
  const lines = pcLines(ctx.data.runnerCheck, ctx.list.map((e) => e.repo));
  const warn = lines.some((l) => l.warn);
  return (
    <span className="run-pc" data-testid="pc-check" title={PC_NOT_LIVE}>
      {lines.map((l, n) => (
        <span key={n} className={`run-pc-line${l.warn ? ' run-pc-warn' : ''}`} data-testid="pc-line" data-warn={l.warn || undefined}>
          {l.text}
          {l.files && (
            <span className="run-pc-files" data-testid="pc-files">
              <span className="run-pc-files-head">{l.filesHead}</span>
              {l.files.map((file, i) => (
                <code key={i} className="run-pc-file" data-testid="pc-file">
                  {file}
                </code>
              ))}
            </span>
          )}
          {n === lines.length - 1 && (
            <>
              {' '}
              <span className="muted run-pc-live" data-testid="pc-not-live">({PC_NOT_LIVE})</span>
              {warn && <CopyButton text={CHECK_COMMAND} label={`Copy the check command: ${CHECK_COMMAND}`} />}
            </>
          )}
        </span>
      ))}
    </span>
  );
}

/** "Add to run list" on a batch heading (owner only). Disabled, with the reason, when it can't go on the list. */
export function RunListAdd({ repo, letter, firstId }: { repo: string; letter: string | null; firstId: string | null }) {
  const ctx = useRunList();
  const o = useOwner();
  if (!ctx) return null;
  const { data, list, save, busy } = ctx;
  const p = data.projects.find((x) => x.repo === repo);
  const b = p ? batchOfEntry(projectBatches(p, codeIndex(data)), { repo, letter, ids: [firstId ?? ''] }) : null;
  const problem = repo.toLowerCase() === 'backlogkit' ? SELF_REFUSAL : b ? addProblem(data, repo, b) : 'This batch is not in the plan any more.';
  const entry = b && !problem ? entryOf(repo, b) : null;
  const on = !!b && hasEntry(list, entryOf(repo, b));
  const label = b ? entryLabel(repo, b.letter, entryOf(repo, b).ids) : repo;
  const why = on ? 'It is on the run list.' : problem;
  // BL-57: a batch the runner could build but will not, because it is not on the list. Everyone sees it.
  const off = entry && !on ? (
    <span className="run-off" data-testid="run-off">
      {NOT_ON_RUN_LIST}
    </span>
  ) : null;
  if (!o.unlocked) return off;
  return (
    <>
      <button
        type="button"
        className={`move run-add${on ? ' is-on' : ''}`}
        data-testid="run-add"
        disabled={busy || !entry || on}
        title={why ?? 'Put this batch at the bottom of the run list'}
        aria-label={why ? `Add to run list: ${why}` : `Add ${label} to the run list`}
        onClick={() => entry && void save(addEntry(list, entry), `${label} is on the run list now, ${nth(list.length + 1)}.`)}
      >
        {on ? 'On the run list ✓' : 'Add to run list'}
      </button>
      {off}
    </>
  );
}


// ---- BL-61: what is left out of the list, and what it will unlock (two folds) ----
// Their titles sit on the "Run list" heading row (room there, so the top batch box stays on the first screen); an open
// fold's lines show under the list.

export const FOLD_LEFT_KEY = 'backlogkit.fold.run-left-out';
export const FOLD_UNSTICK_KEY = 'backlogkit.fold.run-unstick';
/** The page's words never use "Ready" as a label (one vocabulary, BL-14): this is the owner's "ready, not in the list". */
export const LEFT_OUT_TITLE = 'Can be built, not in the list';
export const LEFT_OUT_HELP = 'Batches the runner could build that are not on this list, so it will not build them.';
export const LEFT_OUT_NONE = 'Every batch that can be built is in the list.';
export const LEFT_OUT_SELF = "backlogkit's own batches are not here: the runner never builds them. Build them in a normal Claude Code chat.";
export const UNSTICK_TITLE = 'Will come unstuck';
export const UNSTICK_HELP = 'Stuck items that this list frees: everything they wait for is built, or is built by a line of this list.';
export const UNSTICK_NONE = 'Nothing on this list frees a stuck item.';

function readFold(key: string): boolean {
  try {
    return localStorage.getItem(key) === 'open';
  } catch {
    return false;
  }
}

/** A fold's open or closed, remembered in this browser (closed by default). */
function useFold(key: string): [boolean, () => void] {
  const [open, setOpen] = useState(() => readFold(key));
  const toggle = () => {
    const next = !open;
    setOpen(next);
    try {
      localStorage.setItem(key, next ? 'open' : 'closed');
    } catch {
      // storage blocked: remembered until the page is reloaded
    }
  };
  return [open, toggle];
}

function FoldHead({ testId, title, count, help, open, toggle }: { testId: string; title: string; count: number; help: string; open: boolean; toggle: () => void }) {
  return (
    <button type="button" className={`run-fold-head${open ? ' is-open' : ''}`} data-testid={testId} data-open={open || undefined} aria-expanded={open} title={help} onClick={toggle}>
      <span aria-hidden="true">{open ? '▾' : '▸'}</span> {title} <span className="muted count">({count})</span>
    </button>
  );
}

/** BL-61: the folds' state and what they show, from what the page has already loaded (no new request). */
function useRunListFolds(unstick: ReturnType<typeof willUnstick>) {
  const ctx = useRunList();
  const left = useFold(FOLD_LEFT_KEY);
  const un = useFold(FOLD_UNSTICK_KEY);
  const out = useMemo(() => (ctx ? leftOut(ctx.data, ctx.list, ctx.sort) : { batches: [], self: 0 }), [ctx]);
  const openStuck = () => document.getElementById('lane-stuck')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const heads = (
    <span className="run-fold-heads" data-testid="run-folds">
      <FoldHead testId="fold-left-out" title={LEFT_OUT_TITLE} count={out.batches.length} help={LEFT_OUT_HELP} open={left[0]} toggle={left[1]} />
      <FoldHead testId="fold-unstick" title={UNSTICK_TITLE} count={unstick.items.length} help={UNSTICK_HELP} open={un[0]} toggle={un[1]} />
      {unstick.more > 0 && (
        <button type="button" className="linkish run-fold-more" data-testid="unstick-more" title="Go to Stuck" onClick={openStuck}>
          {unstick.more} more stuck {unstick.more === 1 ? 'item waits' : 'items wait'} for things that are not in this list
        </button>
      )}
    </span>
  );
  const bodies = (left[0] || un[0]) && <FoldBodies out={out} unstick={unstick} left={left[0]} un={un[0]} />;
  return { heads, bodies };
}

/** BL-61: the open folds' lines. Everyone sees them; the buttons are the owner's (unlocked). */
function FoldBodies({ out, unstick, left, un }: { out: ReturnType<typeof leftOut>; unstick: ReturnType<typeof willUnstick>; left: boolean; un: boolean }) {
  const ctx = useRunList();
  const o = useOwner();
  if (!ctx) return null;
  const { list, save, busy, items } = ctx;
  const can = o.unlocked;
  return (
    <div className="run-fold-bodies">
      {left && (
        <div className="run-fold-body" data-testid="fold-left-out-body">
          <h4>
            {LEFT_OUT_TITLE} <span className="muted count">({out.batches.length})</span>
          </h4>
          {/* BL-81: all of one repo's at once. */}
          {can && out.batches.length > 0 && (
            <p className="run-add-repos">
              {byRepo(out.batches).map((g) => {
                const n = g.items.length;
                return (
                  <button key={g.repo.toLowerCase()} type="button" className="move" data-testid="left-out-add-repo" data-repo={g.repo} disabled={busy} title={`Put ${g.repo}'s batches below at the bottom of the run list`} onClick={() => void save(addEntries(list, g.items.map((b) => b.entry)), `${g.repo}: ${n} ${n === 1 ? 'batch' : 'batches'} added to the run list.`)}>
                    Add all of {g.repo} ({n})
                  </button>
                );
              })}
            </p>
          )}
          {out.batches.length ? (
            <ul className="run-fold-list">
              {out.batches.map((b) => (
                <li key={b.key} data-testid="left-out" data-key={b.key}>
                  <span data-testid="left-out-label">{b.label}</span>
                  {can && (
                    <button type="button" className="move" data-testid="left-out-add" disabled={busy} title="Put this batch at the bottom of the run list" onClick={() => void save(addEntry(list, b.entry), `${b.label} is on the run list now, ${nth(list.length + 1)}.`)}>
                      Add
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted run-fold-empty" data-testid="left-out-none">{LEFT_OUT_NONE}</p>
          )}
          {out.self > 0 && <p className="muted run-fold-note" data-testid="left-out-self">{LEFT_OUT_SELF}</p>}
        </div>
      )}
      {un && (
        <div className="run-fold-body" data-testid="fold-unstick-body">
          <h4>
            {UNSTICK_TITLE} <span className="muted count">({unstick.items.length})</span>
          </h4>
          {unstick.items.length ? (
            <ul className="run-fold-list">
              {unstick.items.map((u) => {
                const unlocker = unlockerName(list[u.line - 1]!);
                return (
                  <li key={`${u.repo}:${u.id}`} className={u.warn ? 'run-fold-warn' : ''} data-testid="unstick" data-warn={u.warn ?? undefined}>
                    <span data-testid="unstick-text">{u.text}</span>
                    {u.warn === 'before' && (
                      <>
                        <span className="run-fold-why" data-testid="unstick-why">⚠ It is built before the thing it waits for.</span>
                        {can && (
                          <button type="button" className="move" data-testid="unstick-fix" disabled={busy} onClick={() => {
                            items.close();
                            void save(placeAfter(list, u.ownKey, u.unlockerKey), `${u.ownName} is below ${unlocker} now, so it is built after the thing it waits for.`);
                          }}>
                            Move {u.ownName} below {unlocker}
                          </button>
                        )}
                      </>
                    )}
                    {u.warn === 'missing' && (
                      <>
                        <span className="run-fold-why" data-testid="unstick-why">⚠ Its own batch, {u.ownName}, is not in the list, so it is not built.</span>
                        {can && (
                          <button type="button" className="move" data-testid="unstick-add" disabled={busy} title={`Put ${u.ownName} right below line ${u.line}`} onClick={() => void save(insertAfter(list, u.ownEntry, u.unlockerKey), `${u.ownName} is on the run list now, right below line ${u.line}.`)}>
                            Add
                          </button>
                        )}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted run-fold-empty" data-testid="unstick-none">{UNSTICK_NONE}</p>
          )}
        </div>
      )}
    </div>
  );
}
