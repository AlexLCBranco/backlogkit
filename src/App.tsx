// The site: Home (five lanes across all repos with a number strip on top, BL-14), Projects (one compact card each,
// BL-10), Ideas, Everything built, and Build order (BL-23, OrderPage.tsx), under the shared pinned header (BL-19, NAV_PATTERN.md). Every state lives in
// the address (src/nav.ts); old #/p/<repo> and #/all addresses still open Home.
import { startPolling, takeNews } from './poll';
import { POLL_MS } from './runStatus';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Header, type PageHistory } from './Header';
import { PageRows } from './PageRows';
import { hasProjects, hrefOf, navLabel, parseHash, resolveProjects, shownPlace, titleOf, type Nav } from './nav';
import { SelectionBar, SelectionStyle, createSelectionStore, selectionText, useMarqueeSelection } from './selection';
import type { Data, Estimate, Idea, Project } from './types';
import { SiteVersion } from './SiteVersion';
import { BUILD_INFO } from './build-info';
import { CopyButton, CopyMessage } from './CopyButton';
import { BATCH_HELP, batchChoices, batchesOf, batchName, batchPlaces, NO_BATCH_NOTE, batchRef, projectBatchLine, type Batch } from './batches';
import { BatchMenu, dropBatch, dragged, setDragged } from './BatchMenu';
import { BatchWarnings } from './BatchWarnings';
import { batchProblems } from '../lib/moves.mjs';
import { CodeBox } from './CodeBox';
import { OrderPage } from './OrderPage';
import { GraveyardPage } from './GraveyardPage';
import { GoPublicPage } from './GoPublicPage';
import { RunnerPage } from './RunnerPage';
import { isDead, living } from './graveyard';
import { LastSessions, YourTurn, YourTurnLine } from './SessionsToRun';
import { RunListAdd, RunListBox, RunListProvider } from './RunListBox';
import { ListHealth } from './ListHealth';
import { AddedToday, CardAdded } from './AddedToday';
import { ReasonSelect } from './ReasonSelect';
import { codePrefixes, lookupCode, parseCode } from './code';
import { ANSWER_MAX, answerLines, moreText, nothingText, type AnswerLine } from './answer';
import { askLines, askWhy, checkRow, codeIndex, readyText, stuckCardId, stuckGroup, stuckGroups, stuckSummary, unstickText } from './waits';
import { MoveButton, NoticeBar, OwnerContext, OwnerControl, useOwner, useOwnerState } from './owner';
import { saveSort, sortProjects, type SortKey } from './sort';
import { SiteLinks, SitesFolds, SitesTag, sitesCardId } from './Sites';
import { estimateTotal, formatDuration, ideaMarkdown } from '../lib/lists.mjs';
import {
  LANES,
  boardIdeas,
  boardItems,
  builtCutoff,
  builtGroups,
  loadSeen,
  markSeen,
  newCutoff,
  newDone,
  saveSeen,
  ideaMatches,
  inFilter,
  laneCounts,
  projectUnblockCount,
  matches,
  projectLaneCounts,
  ideaGroups,
  planTargets,
  type BoardIdea,
  type BoardItem,
  type Lane,
  type WhyKey,
} from './board';

/** A field nobody filled in shows as a dash, never a guess. */
const DASH = '—';
const dash = (v: ReactNode | null | undefined) => (v === null || v === undefined || v === '' ? DASH : v);
const day = (iso: string | null) => (iso ? iso.slice(0, 10) : null);

// Time estimates (BL-8): a guess on planned items, the measured time on built ones, measured suite times per repo.
export const suiteText = (p: Project) => {
  const s = p.suite;
  if (!s || (!s.last && !s.longest)) return null;
  const one = (x: { minutes: number } | null) => (x ? formatDuration({ min: x.minutes, max: x.minutes })!.replace('~', '') : DASH);
  return `last ${one(s.last)} · longest ${one(s.longest)}`;
};

function EstimateBadge({ e }: { e: Estimate | null }) {
  if (!e) return null;
  if (!e.ok) return <span className="badge estimate bad" data-testid="estimate" title={`Estimate line not readable: ${e.raw}`}>estimate unreadable</span>;
  return (
    <span className="badge estimate" data-testid="estimate" title="Estimate (a guess): build = a Claude Code session building it; suite = the repo's full local test suite">
      build {formatDuration(e.build)} · suite {formatDuration(e.suite)}
    </span>
  );
}

function TookBadge({ t }: { t: Estimate | null }) {
  if (!t) return null;
  if (!t.ok) return <span className="badge took bad" data-testid="took" title={`Time not readable: ${t.raw}`}>time unreadable</span>;
  const n = (d: Estimate['build']) => formatDuration(d)!.replace('~', '');
  return (
    <span className="badge took" data-testid="took" title="Measured: build session and full local test suite">
      took {n(t.build)}{t.suite ? ` · suite ${n(t.suite)}` : ''}
    </span>
  );
}

/** "build ~5 min · suite ~1 min (1 of 2 items estimated)", or "— (no estimates yet)". */
export function estimateText(items: { estimate: Estimate | null }[]): string {
  const t = estimateTotal(items);
  return t.estimated ? `build ${formatDuration(t.build)} · suite ${formatDuration(t.suite)} (${t.estimated} of ${t.total} items estimated)` : `${DASH} (no estimates yet)`;
}

/** Shown only when at least one item has an estimate (BL-12: no "— (no estimates yet)" line). */
export function EstimateTotal({ items, label = 'Estimated' }: { items: { estimate: Estimate | null }[]; label?: string }) {
  if (!estimateTotal(items).estimated) return null;
  return (
    <p className="muted estimate-total" data-testid="estimate-total">
      {label}: {estimateText(items)}
    </p>
  );
}

/** Internal navigation: links keep their address (open in a new tab works) but move through the app's history. */
const GoContext = createContext<(n: Nav, replace?: boolean) => void>(() => {});
/** The page's data, for parts deep in the page that need another item's project (BL-27: the batch menu). */
export const DataContext = createContext<Data | null>(null);
export function NavLink({ to, className, children, testId }: { to: Nav; className?: string; children: ReactNode; testId?: string }) {
  const go = useContext(GoContext);
  return (
    <a
      href={hrefOf(to)}
      className={className}
      data-testid={testId}
      onClick={(e: MouseEvent) => {
        e.stopPropagation();
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        go(to);
      }}
    >
      {children}
    </a>
  );
}

const STATUS_GROUPS: { key: string; label: string; test: (p: Project) => boolean }[] = [
  { key: 'active', label: 'Active', test: (p) => !p.noFiles && p.status === 'active' },
  { key: 'paused', label: 'Paused', test: (p) => !p.noFiles && p.status === 'paused' },
  { key: 'retired', label: 'Retired', test: (p) => !p.noFiles && p.status === 'retired' },
  { key: 'none', label: 'No status', test: (p) => !p.noFiles && !['active', 'paused', 'retired'].includes(p.status ?? '') },
  { key: 'nofiles', label: 'No backlog files', test: (p) => p.noFiles },
];

function ExtLink({ href, children }: { href: string | null; children: ReactNode }) {
  if (!href) return <>{DASH}</>;
  return (
    <a href={href} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
      {children}
    </a>
  );
}

/** The card's tooltip (BL-10): suite times and the planned items' estimate total. */
export function cardTooltip(p: Project): string {
  const planned = p.planned.filter((s) => s.kind !== 'other').flatMap((s) => s.items);
  return `Suite time: ${suiteText(p) ?? DASH}\nEstimated: ${planned.length ? estimateText(planned) : DASH}`;
}

export function Card({ p, onOpen, sort, unblock = 0 }: { p: Project; onOpen?: () => void; sort: SortKey; unblock?: number }) {
  const lanes = projectLaneCounts(p);
  return (
    <article id={sitesCardId(p.repo)} className={`card${onOpen ? ' clickable' : ''}`} data-testid={`card-${p.repo}`} onClick={onOpen} title={cardTooltip(p)}>
      <header>
        <h3>{onOpen ? <NavLink to={{ page: 'board', p: [p.repo], q: '', sort }}>{p.repo}</NavLink> : p.repo}</h3>
        <span className={`status status-${p.status ?? 'none'}`}>{dash(p.status)}</span>
      </header>
      <p className="desc">{dash(p.description)}</p>
      {p.warning && <p className="warning" role="alert">⚠ {p.warning}</p>}
      {p.error && <p className="error" role="alert">✕ {p.error}</p>}
      <p className="meta" data-testid="meta">
        <span data-testid="meta-line">
          <span className="nw">{dash(p.latestVersion && `v${p.latestVersion}`)}</span> · <span className="nw">{dash(p.devices?.join(', '))}</span> ·{' '}
          <span className="nw">pushed {dash(day(p.github?.pushedAt ?? null))}</span> · <span className="nw">built {dash(p.latestBuiltDate)}</span>
        </span>{' '}
        · <span data-testid="repo-link"><ExtLink href={p.github?.url ?? null}>repo</ExtLink></span>
        {p.github && (p.github.private || p.github.archived) && (
          <span className="muted"> ({[p.github.private && 'private', p.github.archived && 'archived'].filter(Boolean).join(', ')})</span>
        )}
      </p>
      {/* BL-60: the sites on a line of their own (one site, or private and public), then what only one of them has. */}
      <p className="meta sites-line" data-testid="sites-line">
        <SiteLinks p={p} link={<ExtLink href={p.url}>{p.url?.replace(/^https?:\/\//, '')}</ExtLink>} />
      </p>
      <SitesFolds p={p} />
      <p className="counts" data-testid="counts">
        {p.error ? (
          DASH
        ) : (
          <>
            Stuck <b className={lanes.stuck ? 'blocked-count' : ''}>{lanes.stuck}</b>
            {unblock > 0 && <span className="unblock-count" data-testid="card-unblock"> ({readyText(unblock)})</span>} · Will be built next <b>{lanes.next}</b> · Waiting for your OK{' '}
            <b>{lanes.waiting}</b> · Ideas <b>{lanes.ideas}</b>
          </>
        )}
      </p>
      <CardAdded p={p} />
    </article>
  );
}

/** BL-60: once the Projects page is drawn, bring a project's card (its private / public sites) into view and mark it. */
function scrollToCard(repo: string, tries = 30) {
  const el = document.getElementById(sitesCardId(repo));
  if (!el) {
    if (tries > 0) requestAnimationFrame(() => scrollToCard(repo, tries - 1));
    return;
  }
  el.scrollIntoView?.({ block: 'center' });
  el.classList.add('card-flash');
  setTimeout(() => el.classList.remove('card-flash'), 1600);
}

export function ProjectsPage({ data, nav, go }: { data: Data; nav: Nav; go: (n: Nav) => void }) {
  const sort = nav.sort;
  const index = useMemo(() => codeIndex(data), [data]);
  return (
    <div className="home">
      {STATUS_GROUPS.map((g) => {
        const list = sortProjects(data.projects.filter(g.test), sort);
        if (!list.length) return null;
        return (
          <section key={g.key} data-testid={`group-${g.key}`}>
            <h2>
              {g.label} <span className="muted">{list.length}</span>
            </h2>
            <div className="cards">
              {list.map((p) => (
                <Card key={p.repo} p={p} sort={sort} unblock={projectUnblockCount(p, index)} onOpen={() => go({ page: 'board', p: [p.repo], q: '', sort })} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/**
 * Answering a stuck item (BL-16): "Answer" opens a text box; Send (or Enter, BL-70) writes the answer into the repo's
 * FEATURE_BACKLOG.md (one commit) and the item leaves Stuck. Locked: a line saying how to answer. Moves off: nothing.
 */
function StuckAnswer({ item, question, n = 0 }: { item: BoardItem; question?: string; n?: number }) {
  const o = useOwner();
  // BL-24: a stuck item whose every wait has shipped gets "Unstick": the same box, filled in, still editable.
  const ready = !!item.waits?.ready;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false); // BL-70: a second Enter while it is sending does nothing
  if (!o.canMove || !item.id) return null;
  if (!o.unlocked)
    return n > 0 ? null : (
      <p className="muted answer-locked" data-testid="answer-locked">
        {ready ? 'Unlock as owner to unstick' : 'Unlock as owner to answer'}
      </p>
    );
  if (!open)
    return (
      <div className="answer-row">
        <button
          type="button"
          className="move"
          data-testid={ready ? 'unstick' : 'answer'}
          onClick={() => {
            if (ready) setText(unstickText(item.waits!));
            setOpen(true);
          }}
        >
          {ready ? 'Unstick' : 'Answer'}
        </button>
      </div>
    );
  const cancel = () => {
    setOpen(false);
    setText('');
    setErr(null);
  };
  return (
    <form
      className="answer-form"
      data-testid="answer-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (sending.current) return;
        if (!text.trim()) return setErr('Type an answer first.');
        sending.current = true;
        setBusy(true);
        setErr(null);
        const error = await o.move({ action: 'answer', repo: item.repo, id: item.id!, answer: text, ...(question ? { question } : {}) });
        sending.current = false;
        setBusy(false);
        setErr(error); // on success the item has left Stuck and this form is gone
      }}
    >
      <textarea
        aria-label={question ? `Answer for ${item.id}, question ${n + 1}` : `Answer for ${item.id}`}
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          // BL-70: Enter sends, Shift+Enter is a new line. An Enter that only finishes an accent or a word is not a send.
          if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
          e.preventDefault();
          if (!e.repeat) e.currentTarget.form?.requestSubmit(); // a key held down sends once
        }}
        autoFocus
      />
      <button type="submit" disabled={busy}>{busy ? '…' : 'Send'}</button>
      <button type="button" className="cancel" onClick={cancel} disabled={busy}>
        Cancel
      </button>
      {err && (
        <span className="error" role="alert" data-testid="answer-error">
          {err}
        </span>
      )}
    </form>
  );
}

/**
 * BL-42: what a row under "Answer these" asks: one line on why it is there, then every question of its Blocked line,
 * word for word, each with its own Answer box. A note that asks nothing is shown whole, with one box.
 */
function AskBlock({ item }: { item: BoardItem }) {
  const ask = askLines(item.blockedNote?.text);
  const several = ask.asks && ask.questions.length > 1;
  return (
    <div className="ask" data-testid="ask">
      <p className="row-why" data-testid="row-why">{askWhy(ask)}</p>
      <ul className="ask-list">
        {(ask.questions.length ? ask.questions : [null]).map((q, n) => (
          <li key={`${n}:${q ?? ''}`} data-testid="question">
            {q ? (
              <span className="blocked-note" data-testid="blocked-note">{q}</span>
            ) : (
              <span className="muted">Its “Blocked:” line is empty: it does not say why it is stuck.</span>
            )}
            <StuckAnswer item={item} question={several ? q! : undefined} n={n} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function BoardLine({ item, first }: { item: BoardItem; first: boolean }) {
  if (item.lane === 'stuck') {
    const asks = stuckGroup(item.waits) === 'answer';
    return (
      <div
        id={item.id ? stuckCardId(item.repo, item.id) : undefined}
        className={`stuck-card${first ? ' group-start' : ''}${item.waits?.ready ? ' can-unblock' : ''}`}
        data-testid="stuck-card"
      >
        <ItemDetails item={item} first={false} />
        {asks && <AskBlock item={item} />}
        {item.waits && <WaitsChecklist item={item} />}
        {!asks && <StuckAnswer item={item} />}
      </div>
    );
  }
  return <ItemDetails item={item} first={first} />;
}

function ItemDetails({ item, first, drag = false }: { item: BoardItem; first: boolean; drag?: boolean }) {
  const label = `Copy ${item.id ?? item.title}`;
  const o = useOwner();
  const data = useContext(DataContext);
  const canDrag = drag && o.unlocked && !!item.id;
  const stuckTag = item.lane === 'stuck' && item.batch && !drag && (
    <span
      className="tag batch-tag"
      data-testid="batch-tag"
      title={item.readyAgain ? `This item is in Batch ${item.batch}. Everything it waited for is built, so it is built with that batch.` : `This item is in Batch ${item.batch}: that batch is short of it until it is unstuck`}
    >
      Batch {item.batch}
    </span>
  );
  // BL-31: in "Will be built next", an item that is ready to go again says so (it is also in Stuck).
  const againTag = drag && item.readyAgain && (
    <span className="tag again-tag" data-testid="again-tag" title="Everything it waited for is built. The chat unblocks it and builds it with this batch.">
      ready to go again
    </span>
  );
  return (
    <details
      className={`bitem${first ? ' group-start' : ''}`}
      data-testid="board-item"
      data-repo={item.repo}
      data-select-key={item.key}
      draggable={canDrag || undefined}
      title={canDrag ? 'Drag onto another batch to move it there' : undefined}
      onDragStart={canDrag ? (e) => {
        setDragged({ repo: item.repo, id: item.id!, batch: item.batch ?? null });
        e.dataTransfer.setData('text/plain', item.id!);
        e.dataTransfer.effectAllowed = 'move';
      } : undefined}
      onDragEnd={canDrag ? () => setDragged(null) : undefined}
    >
      <summary>
        <ProjectLabel repo={item.repo} />
        <span className="title">
          {item.short ?? item.title}
          {!item.short && item.lane !== 'done' && (
            <span className="badge no-summary" data-testid="no-summary" title="This spec has no “In short” line yet">
              no summary yet
            </span>
          )}
          <SitesTag chip={item.sites} />
          {item.section === 'ready' && item.id && !item.table ? (
            <BatchMenu repo={item.repo} id={item.id} current={item.batch ?? null} choices={batchChoices(data?.projects.find((p) => p.repo === item.repo))}>
              {stuckTag}
              {againTag}
            </BatchMenu>
          ) : (
            stuckTag
          )}
        </span>
        {item.lane === 'waiting' && item.id && (
          <MoveButton label="Give OK" title={`Give OK to ${item.id}: it moves to “Will be built next” in ${item.repo}`} req={{ action: 'ready', repo: item.repo, id: item.id }} />
        )}
        <CopyButton text={item.markdown} label={label} />
        {item.id && <span className="id">{item.id}</span>}
      </summary>
      <div className="body">
        {item.short && item.short !== item.title && <div className="spec-title">{item.title}</div>}
        {item.date && <div className="muted when">{item.date}</div>}
        {(item.estimate || item.took) && (
          <div className="badges">
            <EstimateBadge e={item.estimate} />
            <TookBadge t={item.took} />
          </div>
        )}
        {item.lane === 'stuck' && item.waits && item.blockedNote && (
          <div className="muted original-note" data-testid="original-note">
            Original note: {item.blockedNote.text}
            {item.blockedNote.date && <span className="note-date"> ({item.blockedNote.date})</span>}
          </div>
        )}
        {item.body || item.title}
      </div>
    </details>
  );
}

/** BL-24: "Waits for:" with one ✓ / ⏳ row per item the Blocked note names, and what that item is in small grey text. */
function WaitsChecklist({ item }: { item: BoardItem }) {
  return (
    <div className="checklist" data-testid="checklist">
      <div className="checklist-title">Waits for:</div>
      <ul>
        {item.waits!.refs.map(checkRow).map((r) => (
          <li key={r.id} className={`check check-${r.tone}`} data-testid="check-row">
            <span className="check-mark" aria-hidden="true">{r.mark}</span> <span className="check-text">{r.text}</span>
            {r.unstickFirst && (
              <button
                type="button"
                className="linkish"
                data-testid="go-unstick"
                onClick={() => document.getElementById(stuckCardId(r.unstickFirst!, r.id))?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
              >
                Go to {r.id}
              </button>
            )}
            {r.about && <div className="check-about">{r.about}</div>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** BL-24: Stuck in its groups (Ready to go again, Still waiting); empty groups hidden. BL-33: the items that need an answer are in "Your turn". */
function StuckGroups({ items }: { items: BoardItem[] }) {
  return (
    <>
      {stuckGroups(items).filter((g) => g.key !== 'answer').map(
        (g) =>
          g.items.length > 0 && (
            <div key={g.key} className={`stuck-group stuck-group-${g.key}`} data-testid={`stuck-group-${g.key}`}>
              <h3>
                {g.label} <span className="muted count">({g.items.length})</span>
              </h3>
              <p className="muted stuck-help">{g.help}</p>
              {grouped(g.items)}
            </div>
          ),
      )}
    </>
  );
}

const laneId = (k: Lane) => `lane-${k}`;

/**
 * The big numbers; a click scrolls to that part. BL-34: first "Needs your answer" (red only above 0, goes to "Your
 * turn"), then one per lane. Only that first tile is ever red; "Done" is green only while something is new (BL-18).
 */
function NumberStrip({ counts, answers, unblock, fresh }: { counts: Record<Lane, number>; answers: number; unblock: string; fresh: boolean }) {
  const tiles: { key: string; label: string; n: number; to: string; has: boolean }[] = [
    { key: 'answer', label: 'Needs your answer', n: answers, to: 'your-turn', has: answers > 0 },
    ...LANES.map((l) => ({ key: l.key, label: l.label, n: counts[l.key], to: laneId(l.key), has: l.key === 'done' ? fresh : counts[l.key] > 0 })),
  ];
  return (
    <nav className="strip" aria-label="Lanes" data-testid="strip" data-no-marquee>
      {tiles.map((t) => (
        <button
          key={t.key}
          type="button"
          className={`strip-n strip-${t.key}${t.has ? ' has' : ''}`}
          data-testid={`strip-${t.key}`}
          title={`Go to “${t.key === 'answer' ? 'Your turn' : t.label}”`}
          onClick={() => document.getElementById(t.to)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        >
          <b>{t.n}</b>
          <span>{t.label}</span>
          {t.key === 'stuck' && unblock && <em className="unblock-count" data-testid="strip-unblock">{unblock}</em>}
        </button>
      ))}
    </nav>
  );
}

function Lane({ k, count, children, extra, always, note }: { k: Lane; count: number; children: ReactNode; extra?: ReactNode; always?: boolean; note?: ReactNode }) {
  const l = LANES.find((x) => x.key === k)!;
  return (
    <section id={laneId(k)} className={`lane lane-${k}${count ? '' : ' is-empty'}`} data-testid={laneId(k)}>
      <h2>
        {l.label} <span className="muted count">{count}</span>
        {note}
      </h2>
      {extra}
      {count || always ? children : <p className="muted empty">{l.empty}</p>}
    </section>
  );
}

/** One project's new built items (BL-18): a row with its count and newest line; a click unfolds the items. */
function DoneGroup({ repo, items }: { repo: string; items: BoardItem[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="done-group" data-testid="done-group" data-repo={repo}>
      <button type="button" className="done-row" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="caret" aria-hidden="true">{open ? '▾' : '▸'}</span>
        <ProjectLabel repo={repo} /> <b>{items.length}</b> <span className="newest">{items[0]!.title}</span>
      </button>
      {open && (
        <ul className="done-items">
          {items.map((i) => (
            <li key={i.key} data-testid="done-item" data-select-key={i.key}>
              <span className="done-title">{i.title}</span>
              {i.id && <span className="id">{i.id}</span>}
              <CopyButton text={i.markdown} label={`Copy ${i.id ?? i.title}`} />
              {i.body && <div className="muted done-detail">{i.body}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * "Will be built next" (BL-25): each project's items under batch headings, in file order. The top batch says "Next
 * session" and is drawn stronger; a Ready item with no letter is "Not in a batch yet · gets its own session" in amber. Each heading
 * copies what to type in a new Claude Code chat. `all` is every board item, so the top batch and the counts stay
 * right while a search or filter hides some items.
 */
function NextLane({ items, again, all }: { items: BoardItem[]; again: BoardItem[]; all: BoardItem[] }) {
  const o = useOwner();
  const [over, setOver] = useState<string | null>(null);
  const repos = [...new Set([...items, ...again].map((i) => i.repo))];
  // BL-31: items ready to go again are built with their batch, so they are shown in it too.
  const shown = new Set([...items, ...again].map((i) => i.key));
  return (
    <>
      {repos.map((repo) => {
        const readyAll = all.filter((i) => i.repo === repo && i.section === 'ready');
        const batches = batchesOf(readyAll);
        const problems = batchProblems(readyAll);
        const places = batchPlaces(batches);
        const runs = batches.filter((b) => b.open.length);
        const again = readyAll.filter((i) => i.readyAgain && i.id).map((i) => i.id!);
        return (
          <div key={repo} className="next-project" data-testid="next-project" data-repo={repo}>
            <h3 className="next-project-head">
              <ProjectLabel repo={repo} /> <span className="muted" data-testid="sessions-left">{projectBatchLine(batches)}</span>
            </h3>
            {batches.map((b) => {
              const list = b.open.filter((i) => shown.has(i.key));
              if (!list.length) return null;
              return (
                <div
                  key={b.key}
                  className={`batch${b.top ? ' batch-top' : ''}${b.letter ? '' : ' batch-none'}${over === `${repo}:${b.key}` ? ' drop-over' : ''}`}
                  data-testid="batch"
                  data-batch={b.letter ?? ''}
                  onDragOver={(e) => {
                    if (!o.unlocked || !dropBatch(dragged, repo, b.letter)) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    setOver(`${repo}:${b.key}`);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null);
                  }}
                  onDrop={(e) => {
                    const batch = dropBatch(dragged, repo, b.letter);
                    setOver(null);
                    if (!batch || !dragged) return;
                    e.preventDefault();
                    const { id } = dragged;
                    setDragged(null);
                    void o.move({ action: 'batch', repo, id, batch });
                  }}
                >
                  <div className="batch-head" data-testid="batch-head">
                    <span className="batch-name">{batchName(b)}</span>
                    <span className="batch-when" data-testid="batch-place">{places.get(b.key)}</span>
                    <CopyMessage text={b.message} copy={b.copy} repo={repo} />
                    <RunListAdd repo={repo} letter={b.letter} firstId={b.items[0]?.id ?? null} />
                    <BatchOrder repo={repo} b={b} first={runs[0] === b} last={runs.at(-1) === b} ready={again} />
                  </div>
                  {!b.letter && (
                    <p className="batch-note" data-testid="batch-note">
                      {NO_BATCH_NOTE}
                    </p>
                  )}
                  {b.letter && <BatchWarnings repo={repo} letter={b.letter} problem={problems.get(b.letter)} />}
                  {list.map((i) => (
                    <ItemDetails key={i.key} item={i} first={false} drag />
                  ))}
                </div>
              );
            })}
          </div>
        );
      })}
    </>
  );
}

/** BL-28 (owner only): "Run this next", ▲ and ▼ on a batch heading; saved to the repo, with a message and Undo. */
function BatchOrder({ repo, b, first, last, ready }: { repo: string; b: Batch; first: boolean; last: boolean; ready: string[] }) {
  const o = useOwner();
  const [busy, setBusy] = useState(false);
  const ref = batchRef(b);
  if (!o.unlocked || !ref) return null;
  const name = b.letter ? `Batch ${b.letter}` : ref;
  const go = async (to: 'top' | 'up' | 'down') => {
    setBusy(true);
    await o.move({ action: 'batch-order', repo, batch: ref, to, ...(ready.length ? { ready } : {}) });
    setBusy(false);
  };
  return (
    <span className="batch-order" data-no-marquee>
      {!first && (
        <button type="button" className="move run-next" data-testid="run-next" disabled={busy} title={`Make ${name} the batch the next chat builds`} onClick={() => void go('top')}>
          Run this next
        </button>
      )}
      <button type="button" className="move arrow" data-testid="batch-up" disabled={busy || first} aria-label={`Move ${name} up: it runs one chat sooner`} title={first ? `${name} already runs first` : `Move ${name} up: it runs one chat sooner`} onClick={() => void go('up')}>
        ▲
      </button>
      <button type="button" className="move arrow" data-testid="batch-down" disabled={busy || last} aria-label={`Move ${name} down: it runs one chat later`} title={last ? `${name} already runs last` : `Move ${name} down: it runs one chat later`} onClick={() => void go('down')}>
        ▼
      </button>
    </span>
  );
}

/**
 * BL-39: the big search box on top of Home. It is the site's one search (the address's ?q=, the same as "Go anywhere"
 * → "Search everything"): typing here changes the results at once.
 */
function SearchBox({ q, selected, sort }: { q: string; selected: string[]; sort: SortKey }) {
  const go = useContext(GoContext);
  const set = (text: string, replace: boolean) => go({ page: 'board', p: selected, q: text, sort }, replace);
  return (
    <div className="big-search" data-testid="big-search" data-no-marquee>
      <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
        <circle cx="6.8" cy="6.8" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M10.3 10.3l3.9 3.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <input
        type="search"
        aria-label="Search"
        placeholder="Is it planned or built? Type a few words, like “dark mode”, or a code like BL-4"
        value={q}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => set(e.target.value, true)}
        data-testid="search"
      />
      {q && (
        <button type="button" className="nv-search-clear" aria-label="Leave the search" title="Leave the search" onClick={() => set('', false)} data-testid="search-clear">
          ×
        </button>
      )}
    </div>
  );
}

/** BL-39: while searching words, one line per matching item: project, what it is, and its state in bold. */
function AnswerBox({ q, lines, sort }: { q: string; lines: AnswerLine[]; sort: SortKey }) {
  const shown = lines.slice(0, ANSWER_MAX);
  const open = (l: AnswerLine) => {
    const el = l.selectKey ? document.querySelector<HTMLElement>(`[data-select-key="${CSS.escape(l.selectKey)}"]`) : null;
    if (el instanceof HTMLDetailsElement) el.open = true;
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  return (
    <section className="answer-box" data-testid="answer-box" data-no-marquee aria-label="Is it planned or built?">
      {!lines.length ? (
        <p className="answer-none" data-testid="answer-none">{nothingText(q)}</p>
      ) : (
        <>
          <h2>
            Answer <span className="muted count">{lines.length}</span>
          </h2>
          <ul className="answer-lines">
            {shown.map((l) => {
              const inner = (
                <>
                  <ProjectLabel repo={l.repo} /> <span className="answer-text">{l.text}</span> <b className="answer-state" data-testid="answer-state">{l.state}</b>
                </>
              );
              return (
                <li key={l.key} data-testid="answer-line">
                  {l.code ? (
                    <NavLink to={{ page: 'board', p: [], q: l.code, sort }} className="answer-link">{inner}</NavLink>
                  ) : l.selectKey ? (
                    <button type="button" className="answer-link" onClick={() => open(l)}>{inner}</button>
                  ) : (
                    <span className="answer-link">{inner}</span>
                  )}
                </li>
              );
            })}
          </ul>
          {lines.length > shown.length && <p className="muted answer-more" data-testid="answer-more">{moreText(lines.length - shown.length)}</p>}
        </>
      )}
    </section>
  );
}

const grouped = (list: BoardItem[]) => list.map((i, n) => <BoardLine key={i.key} item={i} first={n > 0 && list[n - 1]!.repo !== i.repo} />);

/**
 * The home page (BL-14): the number strip, then the five lanes in fixed order, for the projects chosen in the What
 * chips (BL-19: in the address). While searching, Done looks through every day and Ideas lists the matching ideas.
 */
export function Home({ data, all = data, q, selected: valid, sort, now }: { data: Data; all?: Data; q: string; selected: string[]; sort: SortKey; now?: Date }) {
  const searching = !!q.trim();
  const today = now ?? new Date();
  const cutoff = newCutoff(today);
  const items = useMemo(() => boardItems(data, sort, searching ? null : cutoff), [data, sort, searching, cutoff]);
  const [seen, setSeen] = useState<string[] | null>(loadSeen);
  const ideas = useMemo(() => boardIdeas(data, sort), [data, sort]);
  // A search that is exactly a code (BL-20): explained in a box on top; the results below are that code's items.
  // BL-44: a dead project's code is still explained (with a line pointing to the Graveyard), but only when no living one has it.
  const code = useMemo(() => parseCode(q, all.projects.map((p) => p.repo), codePrefixes(all)), [all, q]);
  const codeHits = useMemo(() => {
    if (!code) return [];
    const hits = lookupCode(all, code, valid);
    const dead = new Set(all.projects.filter(isDead).map((p) => p.repo));
    const alive = hits.filter((h) => h.repo === null || !dead.has(h.repo));
    return alive.length ? alive : hits;
  }, [all, code, valid]);
  const deadRepos = useMemo(() => all.projects.filter(isDead).map((p) => p.repo), [all]);
  const text = code ? code.code : q;
  const inRepo = (i: { repo: string | null }) => !code?.repo || i.repo === code.repo;
  const visible = items.filter((i) => inFilter(i, valid) && inRepo(i) && matches(i, text));
  const visibleIdeas = ideas.filter((i) => inFilter(i, valid) && inRepo(i) && ideaMatches(i, text));
  const fresh = newDone(visible, seen, today);
  const lastWeek = visible.filter((i) => i.lane === 'done' && i.date! >= builtCutoff(today)).length;
  // BL-33: stuck items that ask the owner something are in "Your turn"; the Waiting lane has the rest.
  const answers = visible.filter((i) => i.lane === 'stuck' && stuckGroup(i.waits) === 'answer');
  const stuckWaiting = visible.filter((i) => i.lane === 'stuck' && stuckGroup(i.waits) !== 'answer');
  const counts = { ...laneCounts(visible, visibleIdeas), stuck: stuckWaiting.length, ...(searching ? {} : { done: fresh.length }) };
  // Marquee selection (BL-13): the selected items' Markdown in page order, grouped by project.
  const selection = useMemo(createSelectionStore, []);
  const marquee = useRef<HTMLDivElement>(null);
  const onMarquee = useMarqueeSelection(selection, marquee);
  const byKey = new Map(visible.map((i) => [i.key, i]));
  const copyText = (keys: ReadonlySet<string>) => {
    const order = [...new Set([...document.querySelectorAll<HTMLElement>('[data-select-key]')].map((e) => e.dataset.selectKey!))]; // an item ready to go again is on the page twice (BL-31)
    return selectionText(order.filter((k) => keys.has(k)).flatMap((k) => (byKey.has(k) ? [byKey.get(k)!] : [])));
  };
  const markAll = () => {
    const next = markSeen(items, seen, fresh, today);
    saveSeen(next);
    setSeen(next);
  };
  const of = (k: Lane) => visible.filter((i) => i.lane === k);
  const unblock = stuckSummary(stuckWaiting);
  const groups = builtGroups(visible);
  // BL-50: on Home (not searching) the "Will be built next" lane comes first, right under the search box and a
  // one-line "Your turn", so it is on the first screen; the numbers and the whole "Your turn" box come after it.
  const nextLane = (
    <Lane
      k="next"
      count={counts.next}
      extra={
        <>
          <p className="muted batch-help" data-testid="batch-help">ⓘ {BATCH_HELP}</p>
          {!searching && <RunListBox />}
          <EstimateTotal items={of('next')} />
        </>
      }
    >
      <NextLane items={of('next')} again={visible.filter((i) => i.readyAgain && i.section === 'ready')} all={items} />
    </Lane>
  );

  return (
    <RunListProvider data={data} sort={sort}>
    <div className="board-page" onPointerDown={onMarquee}>
      <div ref={marquee} className="marquee" aria-hidden="true" data-testid="marquee" />
      <SelectionStyle store={selection} />
      <SelectionBar store={selection} text={copyText} />
      <ListHealth data={data} sort={sort} />
      {!searching && <AddedToday data={data} selected={valid} sort={sort} now={today} />}
      <SearchBox q={q} selected={valid} sort={sort} />
      {code ? <CodeBox query={code} hits={codeHits} dead={deadRepos} /> : searching && <AnswerBox q={q} lines={answerLines(visible, visibleIdeas, items)} sort={sort} />}
      {!searching && <YourTurnLine data={data} sort={sort} selected={valid} answerCount={answers.length} />}
      {!searching && <div className="board next-first">{nextLane}</div>}
      <NumberStrip counts={counts} answers={answers.length} unblock={unblock} fresh={!searching && fresh.length > 0} />
      {!searching && <YourTurn data={data} sort={sort} selected={valid} answers={grouped(answers)} answerCount={answers.length} />}
      {!searching && <LastSessions data={data} sort={sort} selected={valid} />}
      <div className="board">
        {searching && nextLane}
        <Lane k="stuck" count={counts.stuck}>
          <StuckGroups items={stuckWaiting} />
        </Lane>
        <Lane k="waiting" count={counts.waiting} extra={<EstimateTotal items={of('waiting')} />}>{grouped(of('waiting'))}</Lane>
        <Lane k="ideas" count={counts.ideas}>
          {searching ? (
            <ul className="idea-list">
              {visibleIdeas.map((i) => (
                <li key={i.key} data-testid="idea">
                  <ProjectLabel repo={i.repo} /> {i.idea.id && <span className="id">{i.idea.id}</span>} {i.idea.text}
                </li>
              ))}
            </ul>
          ) : (
            ideaGroups(visibleIdeas)
              .filter((g) => g.ideas.length)
              .map((g) => (
                <NavLink key={g.key} className="ideas-group-row" testId="ideas-row" to={{ page: 'ideas', group: g.key, p: valid, q: '', sort }}>
                  <span className="group-name">{g.label}</span> <b>{g.ideas.length}</b> <span className="muted first-idea">{g.ideas[0]!.idea.text}</span>
                </NavLink>
              ))
          )}
        </Lane>
        <Lane k="done" count={counts.done} always={!searching}>
          {searching ? (
            groups.map((g) => (
              <div key={g.repo} className="repo-group" data-testid="built-group" data-repo={g.repo}>
                <h3>
                  {g.repo} <span className="muted count">{g.items.length}</span>
                </h3>
                {g.items.map((i) => (
                  <BoardLine key={i.key} item={i} first={false} />
                ))}
              </div>
            ))
          ) : (
            <>
              <h3 className="done-summary" data-testid="done-summary">
                {fresh.length ? `${fresh.length} new since you last looked` : `Nothing new · ${lastWeek} built in the last 7 days`}
              </h3>
              {builtGroups(fresh).map((g) => (
                <DoneGroup key={g.repo} repo={g.repo} items={g.items} />
              ))}
            </>
          )}
          <p className="all-built">
            {!searching && fresh.length > 0 && (
              <button type="button" className="mark-seen" data-testid="mark-seen" onClick={markAll}>
                Mark all seen
              </button>
            )}
            <NavLink to={{ page: 'built', p: valid, q: '', sort }}>Everything built</NavLink>
          </p>
        </Lane>
      </div>
    </div>
    </RunListProvider>
  );
}

/** A project's name as a neutral label; null = an unassigned idea. */
export function ProjectLabel({ repo }: { repo: string | null }) {
  return repo === null ? (
    <span className="tag tag-unassigned" data-testid="repo-label">Unassigned</span>
  ) : (
    <span className="tag" data-testid="repo-label">{repo}</span>
  );
}


/** Every repo's built items, by day, newest first (the board's "All built" link). */
export function BuiltPage({ data, selected, sort }: { data: Data; selected: string[]; sort: SortKey }) {
  const items = boardItems(data, sort, null).filter((i) => i.lane === 'done' && inFilter(i, selected));
  const days = [...new Set(items.map((i) => i.date!))];
  return (
    <section className="built-page" data-testid="all-built">
      <h2>Everything built</h2>
      {!days.length && <p className="muted">Nothing built anywhere.</p>}
      {days.map((date) => (
        <div key={date} className="section" data-testid="all-built-day">
          <h4>{date}</h4>
          <ul className="built">
            {items
              .filter((i) => i.date === date)
              .map((i) => (
                <li key={i.key}>
                  <ProjectLabel repo={i.repo} /> {i.id && <span className="id">{i.id}</span>} {i.title}
                  <CopyButton text={i.markdown} label={`Copy ${i.id ?? i.title}`} />
                  <TookBadge t={i.took} />
                  {i.body && <div className="muted detail">{i.body}</div>}
                </li>
              ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** An unassigned idea's move: pick the repo it goes to, then Plan it (BL-11). */
function UnassignedMove({ idea, targets }: { idea: Idea; targets: string[] }) {
  const [to, setTo] = useState('');
  if (!useOwner().unlocked) return null;
  return (
    <>
      <select className="move-to" aria-label={`Repo for ${idea.id}`} value={to} onChange={(e) => setTo(e.target.value)} data-testid="move-to">
        <option value="">to repo…</option>
        {targets.map((t) => (
          <option key={t} value={t}>{t}</option>
        ))}
      </select>
      <MoveButton label="Plan it" title={`Plan ${idea.id}: it moves to “Waiting for your OK” in ${to || 'the chosen repo'}`} req={to ? { action: 'idea', repo: to, id: idea.id!, from: 'unassigned' } : null} />
    </>
  );
}

function IdeaRow({ bi, targets }: { bi: BoardIdea; targets: string[] }) {
  const i = bi.idea;
  return (
    <li data-testid="idea" data-repo={bi.repo ?? 'unassigned'}>
      <div className="idea-main">
        <ProjectLabel repo={bi.repo} /> {i.id && <span className="id">{i.id}</span>} <span className="idea-text">{i.text}</span>
        <CopyButton text={ideaMarkdown(i)} label={`Copy ${i.id ?? i.text}`} />
        {i.id && bi.repo === null && <UnassignedMove idea={i} targets={targets} />}
        {i.id && bi.repo !== null && targets.includes(bi.repo) && (
          <MoveButton label="Plan it" title={`Plan ${i.id}: it moves to “Waiting for your OK” in ${bi.repo}`} req={{ action: 'idea', repo: bi.repo, id: i.id }} />
        )}
        <ReasonSelect bi={bi} />
      </div>
      {i.note && <div className="muted idea-note" data-testid="idea-note">{i.note}</div>}
    </li>
  );
}

/**
 * Every idea in one place (BL-7), grouped by why it isn't planned (BL-17): Needs your decision, Waiting on something,
 * Paywall (BL-22), Too big, Not important yet, No reason yet, Maybe never (folded). Unassigned ideas are in it with their own label.
 * `group` (from #/ideas/<group>) scrolls to that group and opens it.
 */
export function IdeasPage({ data, group, selected, sort }: { data: Data; group?: WhyKey; selected: string[]; sort: SortKey }) {
  const groups = ideaGroups(boardIdeas(data, sort).filter((i) => inFilter(i, selected)));
  const targets = planTargets(data);
  useEffect(() => {
    if (group) document.getElementById(`why-${group}`)?.scrollIntoView?.({ block: 'start' });
  }, [group]);
  return (
    <div className="ideas-page">
      {groups.map((g) => {
        const head = (
          <>
            <h3>
              {g.label} <span className="muted count">{g.ideas.length}</span>
            </h3>
            {g.hint && <p className="muted why-hint" data-testid="reason-hint">{g.hint}</p>}
          </>
        );
        const list = g.ideas.length ? (
          <ul className="idea-list">
            {g.ideas.map((bi) => (
              <IdeaRow key={bi.key} bi={bi} targets={targets} />
            ))}
          </ul>
        ) : (
          <p className="muted empty">None.</p>
        );
        return g.folded ? (
          <details key={g.key} id={`why-${g.key}`} className="why-group" data-testid={`why-${g.key}`} open={group === g.key}>
            <summary>{head}</summary>
            {list}
          </details>
        ) : (
          <section key={g.key} id={`why-${g.key}`} className="why-group" data-testid={`why-${g.key}`}>
            {head}
            {list}
          </section>
        );
      })}
    </div>
  );
}

export function Notices({ data }: { data: Data }) {
  return (
    <>
      {data.problems.map((m) => (
        <p key={m} className="warning banner" role="alert">⚠ {m}</p>
      ))}
      {!data.tokenSet && (
        <p className="muted banner" data-testid="no-token">
          No GitHub token set on the server: public repos only; private ones show as unread.
        </p>
      )}
    </>
  );
}

/** Everything below the header, for a given state (no fetching; tests render this directly). A search shows Home. */
export function View({ data: all, nav, go, now }: { data: Data; nav: Nav; go: (n: Nav, replace?: boolean) => void; now?: Date }) {
  const data = useMemo(() => living(all), [all]); // BL-44: dead projects show only on the Graveyard
  const repos = useMemo(() => sortProjects(data.projects.filter((p) => !p.noFiles), nav.sort).map((p) => p.repo), [data, nav.sort]);
  const place = shownPlace(nav);
  const selected = hasProjects(place) ? resolveProjects(nav.p, repos) : [];
  const page =
    place === 'projects' ? (
      <ProjectsPage data={data} nav={nav} go={go} />
    ) : place === 'ideas' ? (
      <IdeasPage data={data} group={nav.group} selected={selected} sort={nav.sort} />
    ) : place === 'built' ? (
      <BuiltPage data={data} selected={selected} sort={nav.sort} />
    ) : place === 'order' ? (
      <OrderPage data={data} selected={selected} sort={nav.sort} />
    ) : place === 'public' ? (
      <GoPublicPage data={data} onSites={(repo) => (go({ page: 'projects', p: [], q: '', sort: nav.sort }), scrollToCard(repo))} />
    ) : place === 'graveyard' ? (
      <GraveyardPage data={all} />
    ) : place === 'run' ? (
      <RunnerPage data={data} now={now} />
    ) : (
      <Home data={data} all={all} q={nav.q} selected={selected} sort={nav.sort} now={now} />
    );
  return (
    <GoContext.Provider value={go}>
      <PageRows nav={nav} repos={repos} go={go} />
      {page}
    </GoContext.Provider>
  );
}

/** This tab's own trail of pages, kept in each history entry (for the header's ← → and their tooltips). */
interface Trail {
  bk: 1;
  idx: number;
  trail: string[];
}
const isTrail = (x: unknown): x is Trail => !!x && typeof x === 'object' && (x as Trail).bk === 1 && Number.isInteger((x as Trail).idx) && Array.isArray((x as Trail).trail);
const currentHash = () => location.hash;

export function App() {
  const [nav, setNav] = useState(() => parseHash(location.hash));
  const [trail, setTrail] = useState<Trail>(() => (isTrail(history.state) ? history.state : { bk: 1, idx: 0, trail: [navLabel(nav)] }));
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const owner = useOwnerState(data, setData);
  const shown = useMemo(() => (data ? living(data) : null), [data]); // BL-44: the header and menus never see dead projects
  const cur = useRef(trail);
  cur.current = trail;

  useLayoutEffect(() => {
    if (!isTrail(history.state)) history.replaceState(trail, '');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The browser's back / forward (and an address typed by hand, which gets a trail entry of its own).
  useLayoutEffect(() => {
    const pop = (e: PopStateEvent) => {
      const n = parseHash(location.hash);
      setNav(n);
      if (isTrail(e.state)) return setTrail(e.state);
      const c = cur.current;
      const next: Trail = { bk: 1, idx: c.idx + 1, trail: [...c.trail.slice(0, c.idx + 1), navLabel(n)] };
      history.replaceState(next, '');
      setTrail(next);
    };
    addEventListener('popstate', pop);
    return () => removeEventListener('popstate', pop);
  }, []);

  /** Every change of what's shown goes through here: a new history entry, or (typing a search) the same one. */
  const go = useCallback((n: Nav, replace = false) => {
    const href = hrefOf(n);
    const shown = parseHash(href);
    const c = cur.current;
    if (replace) {
      const next = { ...c, trail: c.trail.map((t, i) => (i === c.idx ? navLabel(shown) : t)) };
      history.replaceState(next, '', href);
      setTrail(next);
      setNav(shown);
      return;
    }
    if (href === currentHash()) return;
    const idx = c.idx + 1;
    const list = [...c.trail.slice(0, idx), navLabel(shown)];
    history.replaceState({ ...c, trail: list }, ''); // the page we leave learns where → goes
    const next: Trail = { bk: 1, idx, trail: list };
    history.pushState(next, '', href);
    cur.current = next;
    setTrail(next);
    setNav(shown);
    scrollTo(0, 0);
  }, []);

  useEffect(() => {
    fetch('/api/projects')
      .then(async (r) => {
        const body = await r.json().catch(() => null);
        if (!r.ok || !body || body.error) throw new Error(body?.error ?? `HTTP ${r.status}`);
        setData(body as Data);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  // BL-62: while the runner reports it is working, ask for its news once a minute (never while the tab is hidden).
  // Only the runner's status and check are taken from the answer; a failed ask changes nothing.
  const runnerWorking = data?.runnerStatus?.state === 'running';
  useEffect(() => {
    if (!runnerWorking) return;
    return startPolling(() => {
      fetch('/api/projects')
        .then((r) => (r.ok ? r.json() : null))
        .then((body: Data | null) => body && !('error' in body) && setData((d) => (d ? takeNews(d, body) : d)))
        .catch(() => {});
    }, POLL_MS);
  }, [runnerWorking]);

  useEffect(() => {
    document.title = titleOf(nav);
    saveSort(nav.sort);
  }, [nav]);

  // The address always spells out what's shown: project names as the site spells them (old #/p/ZULU → ?p=zulu),
  // Projects' order included.
  useEffect(() => {
    if (!data) return;
    const repos = data.projects.filter((p) => !p.noFiles && !isDead(p)).map((p) => p.repo);
    const canon = { ...nav, p: hasProjects(shownPlace(nav)) ? resolveProjects(nav.p, repos) : [] };
    const href = hrefOf(canon);
    if (href !== currentHash()) {
      history.replaceState(history.state, '', href);
      setNav(parseHash(href));
    }
  }, [data, nav]);

  const pageHistory: PageHistory = {
    back: trail.idx > 0 ? (trail.trail[trail.idx - 1] ?? 'the previous page') : undefined,
    forward: trail.trail[trail.idx + 1],
    onBack: () => history.back(),
    onForward: () => history.forward(),
  };

  return (
    <OwnerContext.Provider value={owner}>
      <DataContext.Provider value={shown}>
      <Header
        nav={nav}
        data={shown}
        history={pageHistory}
        go={go}
        end={
          <>
            <span className="muted stamp" title={data ? `Read from GitHub at ${data.generatedAt}` : 'Reading GitHub…'}>
              {data ? `read ${new Date(data.generatedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : 'reading…'}
            </span>
            <OwnerControl />
          </>
        }
      />
      <main>
        {error && <p className="error banner" role="alert">Could not load projects: {error}</p>}
        {!data && !error && <p className="muted">Reading GitHub…</p>}
        {data && (
          <>
            <Notices data={data} />
            <View data={data} nav={nav} go={go} />
          </>
        )}
      </main>
      <NoticeBar />
      <SiteVersion {...BUILD_INFO} />
      </DataContext.Provider>
    </OwnerContext.Provider>
  );
}
