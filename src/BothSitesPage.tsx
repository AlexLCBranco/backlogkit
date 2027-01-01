// BL-82, BL-88: the "Public vs private" page. One section per project with two sites: both live versions side by side (red
// when the public one is behind) and one table: a row per feature, what each site has of it, grouped by part of the site
// (SITES.md), with what is planned for only one of them in grey. A row's "⋯" saves the owner's wish as an idea in that
// project; nothing here changes a site or a repo's code.
import { useEffect, useRef, useState } from 'react';
import type { SiteVersions } from '../lib/versions.mjs';
import { AnswerForm } from './AnswerForm';
import { NavLink } from './App';
import { useCloseMenu } from './BatchMenu';
import { EMPTY_BOTH, NOTHING, NOT_WRITTEN, NO_SITES_FILE, askedOf, asksFor, filterRows, rowGroups, siteGap, siteRows, twoSiteProjects, type Cell, type SiteRow } from './bothSites';
import type { Nav } from './nav';
import { useOwner } from './owner';
import { SITE_FILTERS, type SiteFilter } from './siteFilter';
import { bothSitesId, isReadable, unreadable } from './Sites';
import type { Data, Project, Sites } from './types';

type Versions = Record<string, SiteVersions>;

/** Both sites' versions, asked once when the page opens; null = still reading. A failed ask reads as "could not read". */
function useVersions(wanted: boolean): Versions | null {
  const [v, setV] = useState<Versions | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let gone = false;
    fetch('/api/versions')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((b: { versions?: Versions } | null) => !gone && setV(b?.versions ?? {}));
    return () => {
      gone = true;
    };
  }, [wanted]);
  return v;
}

function Site({ name, href, version }: { name: 'Private' | 'Public'; href: string | null; version: string | null | undefined }) {
  const id = `both-${name.toLowerCase()}`;
  if (!href) return <span className="muted" data-testid={id}>{name}: not live yet</span>;
  return (
    <a href={href} target="_blank" rel="noreferrer" title={href} data-testid={id}>
      {name}{version ? ` v${version}` : ''} ↗
    </a>
  );
}

function CellView({ cell, site }: { cell: Cell; site: 'private' | 'public' }) {
  const says = `${cell ? 'On' : 'Not on'} the ${site} site`;
  return (
    <td className={`both-cell${typeof cell === 'string' ? ' both-says' : ''}`} data-testid={`both-cell-${site}`}>
      {typeof cell === 'string' ? cell : <span role="img" className={cell ? 'both-yes' : 'both-no'} aria-label={says} title={says}>{cell ? '✓' : '—'}</span>}
    </td>
  );
}

function RowMenu({ row, onPick, onOther }: { row: SiteRow; onPick: (words: string) => Promise<unknown>; onOther: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  useCloseMenu(wrap, open, setOpen);
  return (
    <span className="batch-menu-wrap" ref={wrap} data-no-marquee>
      <button type="button" className="both-more" aria-haspopup="menu" aria-expanded={open} aria-label={`Ask for a change: ${row.feature}`} title="Ask for a change" data-testid="row-menu-button" disabled={busy} onClick={() => setOpen(!open)}>
        {busy ? '…' : '⋯'}
      </button>
      {open && (
        <div className="batch-menu both-menu" role="menu" aria-label={`What to ask for: ${row.feature}`} data-testid="row-menu">
          {asksFor(row).map((words) => (
            <button
              key={words}
              type="button"
              role="menuitem"
              onClick={async () => {
                setOpen(false);
                setBusy(true);
                await onPick(words);
                setBusy(false);
              }}
            >
              {words}
            </button>
          ))}
          <button type="button" role="menuitem" onClick={() => (setOpen(false), onOther())}>
            Something else…
          </button>
        </div>
      )}
    </span>
  );
}

function Row({ p, row, sort }: { p: Project; row: SiteRow; sort: Nav['sort'] }) {
  const o = useOwner();
  const [typing, setTyping] = useState(false);
  const asked = askedOf(row, p.ideas);
  const save = (answer: string) => o.move({ action: 'site-change', repo: p.repo, list: row.list, line: row.line, answer });
  const { planned } = row;
  return (
    <>
      <tr className={planned ? 'both-planned' : undefined} data-testid="both-row" data-kind={row.kind}>
        <th scope="row" title={row.feature === row.line || planned ? undefined : row.line}>
          {planned?.item.id && <><NavLink className="id" to={{ page: 'board', p: [], q: `${p.repo} ${planned.item.id}`, sort }}>{planned.item.id}</NavLink> </>}
          {row.feature}
          {planned?.held && <span className="muted"> · waiting for your OK</span>}
          {asked && <span className="both-asked" data-testid="both-asked" title={`You asked: ${asked.words}`}>{asked.text}</span>}
        </th>
        <CellView cell={row.private} site="private" />
        <CellView cell={row.public} site="public" />
        {o.unlocked && (
          <td className="both-ask">
            <RowMenu
              row={row}
              onOther={() => setTyping(true)}
              onPick={async (words) => {
                const error = await save(words);
                if (error) o.setNotice({ text: error, undo: null, error: true });
              }}
            />
          </td>
        )}
      </tr>
      {typing && (
        <tr>
          <td colSpan={4} className="both-change" data-testid="change-box">
            <p className="muted">What should change about “{row.line}”?</p>
            <AnswerForm
              label={`What should change about “${row.line}”?`}
              empty="Type what should change first."
              onCancel={() => setTyping(false)}
              onSend={async (words) => {
                const error = await save(words);
                if (!error) setTyping(false);
                return error;
              }}
            />
          </td>
        </tr>
      )}
    </>
  );
}

function Table({ p, rows, sort }: { p: Project; rows: SiteRow[]; sort: Nav['sort'] }) {
  const { unlocked } = useOwner();
  if (!rows.length) return <p className="muted" data-testid="both-none">{NOTHING}</p>;
  return (
    <table className="both-table" data-testid="both-table">
      <thead>
        <tr>
          <th scope="col">What</th>
          <th scope="col" className="both-col">Private</th>
          <th scope="col" className="both-col">Public</th>
          {unlocked && <td className="both-ask-col" />}
        </tr>
      </thead>
      {rowGroups(rows).map((g) => (
        <tbody key={g.name} data-testid="both-group">
          <tr>
            <th scope="rowgroup" colSpan={unlocked ? 4 : 3} className="both-group-name">{g.name}</th>
          </tr>
          {g.rows.map((r, i) => <Row key={`${i}:${r.list}:${r.line}`} p={p} row={r} sort={sort} />)}
        </tbody>
      ))}
    </table>
  );
}

function Filters({ repo, rows, now, pick }: { repo: string; rows: SiteRow[]; now: SiteFilter; pick: (f: SiteFilter) => void }) {
  return (
    <div className="nv-chips both-filters" role="group" aria-label={`Which rows of ${repo} to show`}>
      {SITE_FILTERS.map((f) => {
        const text = `${f.label} ${filterRows(rows, f.key).length}`;
        return (
          <button key={f.key} type="button" className="nv-chip" aria-pressed={f.key === now} data-text={text} data-testid={`both-filter-${f.key}`} onClick={() => pick(f.key)}>
            {text}
          </button>
        );
      })}
    </div>
  );
}

function Versions({ p, s, versions }: { p: Project; s: Sites; versions: Versions | null }) {
  const v = versions ? (versions[p.repo] ?? { private: null, public: null }) : undefined;
  return (
    <p className="both-versions" data-testid="both-versions">
      <Site name="Private" href={s.private} version={v?.private} /> · <Site name="Public" href={s.public} version={v?.public} />
      {!v && <span className="muted"> · reading the versions…</span>}
      {siteGap(s, v, p.built).map((g) => (
        <span key={g.text}>
          {' '}· <span className={`both-${g.kind}`} data-testid="both-gap">{g.text}</span>
        </span>
      ))}
    </p>
  );
}

function Section({ p, versions, nav, go }: { p: Project; versions: Versions | null; nav: Nav; go: (n: Nav) => void }) {
  const rows = siteRows(p);
  const now = nav.show?.[p.repo] ?? 'all';
  return (
    <article id={bothSitesId(p.repo)} className="gp-box" data-testid={`both-${p.repo}`}>
      <h2 className="gp-name">{p.repo}</h2>
      {isReadable(p.sites) ? (
        <>
          <Versions p={p} s={p.sites} versions={versions} />
          <Filters repo={p.repo} rows={rows} now={now} pick={(f) => go({ ...nav, page: 'sites', show: { ...nav.show, [p.repo]: f } })} />
          <Table p={p} rows={filterRows(rows, now)} sort={nav.sort} />
          {!p.sites.different && <p className="muted" data-testid="both-unwritten">{NOT_WRITTEN}</p>}
        </>
      ) : (
        <>
          {p.sites ? <p className="sites-error" data-testid="both-broken">{unreadable(p.sites)} {p.sites.error?.why}</p> : <p className="muted" data-testid="both-no-file">{NO_SITES_FILE}</p>}
          {rows.length > 0 && <Table p={p} rows={rows} sort={nav.sort} />}
        </>
      )}
    </article>
  );
}

/** `data` must already be the living projects (App's View passes it so). */
export function BothSitesPage({ data, nav, go }: { data: Data; nav: Nav; go: (n: Nav) => void }) {
  const o = useOwner();
  const list = twoSiteProjects(data);
  const versions = useVersions(list.some((p) => isReadable(p.sites)));
  return (
    <section className="go-public both-page" data-testid="both-sites">
      <p className="muted gp-intro">
        Some projects have two websites: a private one, only for you, and a public one, for everyone. Here is what is different between them.
        {o.unlocked && <span data-testid="both-help"> These buttons (⋯) change no site. They save your wish as an idea in that project, for Claude chat to plan.</span>}
        {o.canMove && !o.unlocked && list.some((p) => isReadable(p.sites)) && <span data-testid="both-locked"> Unlock as owner to say what should change.</span>}
      </p>
      {list.length ? list.map((p) => <Section key={p.repo} p={p} versions={versions} nav={nav} go={go} />) : <p className="muted" data-testid="both-empty">{EMPTY_BOTH}</p>}
    </section>
  );
}
