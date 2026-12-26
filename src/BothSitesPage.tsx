// BL-82: the "Public vs private" page. One section per project with two sites: both live versions side by side (red when
// the public one is behind), what is only on one of them or different on each (SITES.md), and what is planned for only one.
// "change this" saves the owner's words as an idea in that project; nothing here changes a site or a repo's code.
import { useEffect, useState } from 'react';
import type { SiteVersions } from '../lib/versions.mjs';
import { AnswerForm } from './AnswerForm';
import { NavLink } from './App';
import { EMPTY_BOTH, NOTHING, NOT_WRITTEN, NO_SITES_FILE, comingItems, siteGap, twoSiteProjects } from './bothSites';
import { useOwner } from './owner';
import { SitesTag, bothSitesId, isReadable, unreadable } from './Sites';
import type { SortKey } from './sort';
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

function Line({ repo, list, text }: { repo: string; list: string; text: string }) {
  const o = useOwner();
  const [open, setOpen] = useState(false);
  return (
    <li data-testid="both-line">
      {text}
      {o.unlocked && !open && (
        <button type="button" className="move" data-testid="change-this" title="Say what should change. Your words are saved for Claude chat." onClick={() => setOpen(true)}>
          change this
        </button>
      )}
      {open && (
        <div className="both-change" data-testid="change-box">
          <p className="muted">What should change about “{text}”?</p>
          <AnswerForm
            label={`What should change about “${text}”?`}
            empty="Type what should change first."
            onCancel={() => setOpen(false)}
            onSend={async (words) => {
              const error = await o.move({ action: 'site-change', repo, list, line: text, answer: words });
              if (!error) setOpen(false);
              return error;
            }}
          />
        </div>
      )}
    </li>
  );
}

function List({ repo, title, lines, testId }: { repo: string; title: string; lines: string[] | null; testId: string }) {
  return (
    <div className="both-list" data-testid={testId}>
      <h3>
        {title} {!!lines?.length && <span className="muted">{lines.length}</span>}
      </h3>
      {lines?.length ? <ul>{lines.map((l, i) => <Line key={`${i}:${l}`} repo={repo} list={title} text={l} />)}</ul> : <p className="muted">{lines ? NOTHING : NOT_WRITTEN}</p>}
    </div>
  );
}

function Differences({ p, s, versions }: { p: Project; s: Sites; versions: Versions | null }) {
  const v = versions ? (versions[p.repo] ?? { private: null, public: null }) : undefined;
  return (
    <>
      <p className="both-versions" data-testid="both-versions">
        <Site name="Private" href={s.private} version={v?.private} /> · <Site name="Public" href={s.public} version={v?.public} />
        {!v && <span className="muted"> · reading the versions…</span>}
        {siteGap(s, v, p.built).map((g) => (
          <span key={g.text}>
            {' '}· <span className={`both-${g.kind}`} data-testid="both-gap">{g.text}</span>
          </span>
        ))}
      </p>
      <div className="both-lists">
        <List repo={p.repo} title="Only on the private site" lines={s.privateOnly} testId="both-private-only" />
        <List repo={p.repo} title="Only on the public site" lines={s.publicOnly} testId="both-public-only" />
        <List repo={p.repo} title="Different on each site" lines={s.different} testId="both-different" />
      </div>
    </>
  );
}

function Section({ p, versions, sort }: { p: Project; versions: Versions | null; sort: SortKey }) {
  const coming = comingItems(p);
  return (
    <article id={bothSitesId(p.repo)} className="gp-box" data-testid={`both-${p.repo}`}>
      <h2 className="gp-name">{p.repo}</h2>
      {isReadable(p.sites) ? (
        <Differences p={p} s={p.sites} versions={versions} />
      ) : p.sites ? (
        <p className="sites-error" data-testid="both-broken">{unreadable(p.sites)} {p.sites.error?.why}</p>
      ) : (
        <p className="muted" data-testid="both-no-file">{NO_SITES_FILE}</p>
      )}
      {coming.length > 0 && (
        <div className="both-list" data-testid="both-coming">
          <h3>
            Coming <span className="muted">{coming.length}</span>
          </h3>
          <ul>
            {coming.map(({ item, only, held }, i) => (
              <li key={item.id ?? i} data-testid="both-coming-item">
                {item.id && <NavLink className="id" to={{ page: 'board', p: [], q: `${p.repo} ${item.id}`, sort }}>{item.id}</NavLink>} {item.short ?? item.title}
                <SitesTag chip={only} />
                {held && <span className="muted"> · waiting for your OK</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}

/** `data` must already be the living projects (App's View passes it so). */
export function BothSitesPage({ data, sort }: { data: Data; sort: SortKey }) {
  const o = useOwner();
  const list = twoSiteProjects(data);
  const versions = useVersions(list.some((p) => isReadable(p.sites)));
  return (
    <section className="go-public" data-testid="both-sites">
      <p className="muted gp-intro">
        Some projects have two websites: a private one, only for you, and a public one, for everyone. Here is what is different between them. Nothing you do on this page changes a website.
        {o.canMove && !o.unlocked && list.some((p) => isReadable(p.sites)) && <span data-testid="both-locked"> Unlock as owner to say what should change.</span>}
      </p>
      {list.length ? list.map((p) => <Section key={p.repo} p={p} versions={versions} sort={sort} />) : <p className="muted" data-testid="both-empty">{EMPTY_BOTH}</p>}
    </section>
  );
}
