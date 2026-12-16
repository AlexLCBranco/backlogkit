// BL-55: the Run list box on top of "Will be built next", and the "Add to run list" button on each batch. The owner
// picks batches here; the build runner on the PC builds exactly those, in this order. Every change saves the whole
// list at once (RUN_LIST.md, api/move.ts "run-list"), shows one plain sentence with Undo, and needs no reload.
// Logic: runList.ts.
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { useOwner } from './owner';
import { Info } from './SessionsToRun';
import { CopyButton } from './CopyButton';
import { CHECK_COMMAND, INSTALL_COMMAND, PC_NOT_LIVE, START_ASKED, START_EMPTY, START_HOW, START_LINK, START_ONLY_HERE, pcLines } from './pcCheck';
import type { Data } from './types';
import type { SortKey } from './sort';
import { codeIndex } from './waits';
import type { RunEntry } from '../lib/run-list.mjs';
import {
  NOT_ON_RUN_LIST,
  RUN_CANT_PROMISE,
  RUN_CANT_SEE,
  RUN_START,
  SELF_REFUSAL,
  addAll,
  addEntry,
  addProblem,
  batchOfEntry,
  cleanList,
  entryLabel,
  entryOf,
  hasEntry,
  moveEntry,
  projectBatches,
  removeEntry,
  runEntryView,
  runListLines,
  runNowSentence,
  type RunEntryView,
} from './runList';

export const RUN_HELP_TEXT = 'The runner on your PC builds these batches, top to bottom, one new Claude Code chat each. It builds nothing that is not on this list.';

interface RunListCtx {
  data: Data;
  sort: SortKey;
  list: RunEntry[];
  /** Saves this whole list; `say` is the sentence shown once it is saved. */
  save: (next: RunEntry[], say: string) => Promise<void>;
  busy: boolean;
}
const Ctx = createContext<RunListCtx | null>(null);

const nth = (n: number) => `number ${n}`;

/** Gives the box and the batch buttons the list and a way to save it. */
export function RunListProvider({ data, sort, children }: { data: Data; sort: SortKey; children: ReactNode }) {
  const o = useOwner();
  const [busy, setBusy] = useState(false);
  const list = data.runList?.entries ?? [];
  const save = async (next: RunEntry[], say: string) => {
    const clean = cleanList(data, next);
    const left = next.filter((e) => !hasEntry(clean, e)).map((e) => runEntryView(data, e)).filter((v) => v.state === 'built');
    const note = left.length ? `${say} Built, so off the list: ${left.map((v) => v.label).join('; ')}.` : say;
    setBusy(true);
    await o.move({ action: 'run-list', lines: runListLines(clean), note });
    setBusy(false);
  };
  return <Ctx.Provider value={{ data, sort, list, save, busy }}>{children}</Ctx.Provider>;
}

const useRunList = () => useContext(Ctx);

function StateBadge({ v }: { v: RunEntryView }) {
  if (v.state === 'ready') return null;
  if (v.state === 'built')
    return (
      <span className="run-state run-built" data-testid="run-state">
        built ✓{v.version ? ` (v${v.version})` : ''}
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
  const views = useMemo(() => {
    if (!ctx) return [];
    const index = codeIndex(ctx.data);
    return ctx.list.map((e) => runEntryView(ctx.data, e, index));
  }, [ctx]);
  if (!ctx) return null;
  const { list, save, busy, data, sort } = ctx;
  const can = o.unlocked;
  const more = addAll(data, list, sort);
  const added = more.length - list.length;
  const addAllButton = (
    <button
      type="button"
      className="move"
      data-testid="run-add-all"
      disabled={busy || added === 0}
      title={added ? 'Put every batch below that can be built on the list, top to bottom as the page shows them' : 'Every batch that can be built is on the list already'}
      onClick={() => void save(more, `Added ${added} ${added === 1 ? 'batch' : 'batches'} to the run list.`)}
    >
      Add every batch that can be built
    </button>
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
          </span>
        )}
      </div>
      {/* BL-57: what a double-click would build now, from the same views as the entries below. */}
      <p className={`run-now${views.some((v) => v.state === 'ready') ? '' : ' run-now-none'}`}>
        <span data-testid="run-now">{runNowSentence(views)}</span>
        {can && !list.length && addAllButton}
        {/* BL-59: only when the runner's check says the button is set up on the PC. */}
        {data.runnerCheck?.button && <StartButton empty={!list.length} />}
      </p>
      {views.length > 0 && (
        <ol className="run-entries">
          {views.map((v, n) => (
            <li key={v.key} className={`run-entry run-is-${v.state}`} data-testid="run-entry" data-key={v.key}>
              <span className="run-label" data-testid="run-label">{v.label}</span>
              <StateBadge v={v} />
              {can && (
                <span className="run-buttons">
                  <button type="button" className="move arrow" data-testid="run-up" disabled={busy || n === 0} aria-label={`Move ${v.label} up`} title={n === 0 ? 'It is built first already' : 'Build it one place sooner'} onClick={() => void save(moveEntry(list, v.key, -1), `${v.label} is ${nth(n)} on the run list now.`)}>
                    ▲
                  </button>
                  <button type="button" className="move arrow" data-testid="run-down" disabled={busy || n === views.length - 1} aria-label={`Move ${v.label} down`} title={n === views.length - 1 ? 'It is built last already' : 'Build it one place later'} onClick={() => void save(moveEntry(list, v.key, 1), `${v.label} is ${nth(n + 2)} on the run list now.`)}>
                    ▼
                  </button>
                  <button type="button" className="move" data-testid="run-remove" disabled={busy} title="Take it off the run list. It stays in the plan." onClick={() => void save(removeEntry(list, v.key), `${v.label} is off the run list. It stays in the plan.`)}>
                    Remove
                  </button>
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
      <p className="run-next">
        <span data-testid="run-start">{RUN_START}</span> <span className="muted run-cant-see" data-testid="run-cant-see">{RUN_CANT_SEE}</span>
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

/** BL-59: "Start the runner": a plain link to the PC's link type (the browser asks Open? first). Greyed out on an empty list. */
function StartButton({ empty }: { empty: boolean }) {
  const [asked, setAsked] = useState(false);
  if (empty)
    return (
      <>
        <button type="button" className="move run-start-btn" data-testid="run-start-button" disabled title={START_EMPTY}>
          Start the runner
        </button>
        <span className="muted run-start-note" data-testid="run-start-note">{START_EMPTY}</span>
      </>
    );
  return (
    <>
      <a className="move run-start-btn" data-testid="run-start-button" href={START_LINK} title={START_ONLY_HERE} onClick={() => setAsked(true)}>
        Start the runner
      </a>
      <span className="muted run-start-note" data-testid="run-start-note" role="status">{asked ? START_ASKED : START_ONLY_HERE}</span>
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

