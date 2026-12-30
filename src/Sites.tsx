// BL-60: a project's sites. A repo with a SITES.md has two: "Private" (the owner's own copy) and "Public" (the copy
// for everyone), each with its link ("not live yet" is grey text), and folds listing what only one of them has. A repo
// without one has one site: its projects.json link. A SITES.md that breaks the format says which line, never a guess.
import type { MouseEvent, ReactNode } from 'react';
import type { Project, Sites, SitesFile } from './types';
import type { SitesChip } from './board';
import { NavLink } from './App';
import { whereTarget } from './nav';
import { loadSort } from './sort';

const stop = (e: MouseEvent) => e.stopPropagation(); // the card opens on a click; links and folds must not

export const sitesCardId = (repo: string) => `sites-${repo}`;
/** BL-82: the project's section on the Public vs private page. */
export const bothSitesId = (repo: string) => `both-sites-${repo}`;
export const isReadable = (s: SitesFile | null | undefined): s is Sites => !!s && !s.error;
export const unreadable = (s: SitesFile) => (s.error ? `(SITES.md could not be read: line ${s.error.line})` : '');

function SiteLink({ label, href, testId }: { label: string; href: string | null; testId: string }) {
  if (!href)
    return (
      <span className="site-off" data-testid={testId} title={`The ${label.toLowerCase()} site is not live yet`}>
        {label}: not live yet
      </span>
    );
  return (
    <a className="site-link" data-testid={testId} href={href} target="_blank" rel="noreferrer" onClick={stop} title={href}>
      {label} ↗
    </a>
  );
}

function OnlyFold({ title, lines, testId }: { title: string; lines: string[]; testId: string }) {
  return (
    <details className="sites-fold" data-testid={testId} onClick={stop}>
      <summary>
        {title} ({lines.length})
      </summary>
      <ul>{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
    </details>
  );
}

/** The links of the card's meta line: "One site: <link>", "Private ↗ · Public ↗", or the line SITES.md broke on. */
export function SiteLinks({ p, link }: { p: Project; link: ReactNode }) {
  const s = p.sites;
  if (!s)
    return (
      <>
        <span className="nw" data-testid="site-count">{p.twoSites ? 'Two sites:' : 'One site:'}</span> <span data-testid="live-link">{link}</span>
        {p.twoSites && <span className="muted" data-testid="sites-unwritten"> · what is different between them is not written yet</span>}
      </>
    );
  if (!isReadable(s))
    return (
      <span className="sites-error" data-testid="sites-error" title={s.error!.why}>
        {unreadable(s)}
      </span>
    );
  return (
    <span data-testid="site-links">
      <SiteLink label="Private" href={s.private} testId="site-private" /> · <SiteLink label="Public" href={s.public} testId="site-public" />
    </span>
  );
}

/** Under the meta line: what only one site has (public-only only when it has something). Nothing for one site. */
export function SitesFolds({ p }: { p: Project }) {
  if (!isReadable(p.sites)) return null;
  const s = p.sites;
  return (
    <div className="sites-folds" data-testid="sites-folds">
      <OnlyFold title="What only the private one has" lines={s.privateOnly} testId="private-only" />
      {s.publicOnly.length > 0 && <OnlyFold title="What only the public one has" lines={s.publicOnly} testId="public-only" />}
      <NavLink to={whereTarget({ page: 'projects', p: [], q: '', sort: loadSort() }, 'sites')} testId="sites-page-link">See both sites side by side →</NavLink>
    </div>
  );
}

const CHIP: Record<Exclude<SitesChip, null>, { text: string; tip: string }> = {
  private: { text: 'Private only', tip: 'This is built only on your private site.' },
  public: { text: 'Public only', tip: 'This is built only on the public site.' },
  missing: { text: 'Sites?', tip: 'This project has two sites, so every spec must say which one it is for. This one has no “Sites:” line yet.' },
  bad: { text: 'Sites?', tip: 'Its “Sites:” line must say “both”, “private only” or “public only”.' },
};

/** The small chip on an item's card; nothing for "both" (or a project with one site). */
export function SitesTag({ chip }: { chip: SitesChip | undefined }) {
  if (!chip) return null;
  const c = CHIP[chip];
  return (
    <span className={`tag sites-tag sites-tag-${chip}`} data-testid="sites-tag" title={c.tip}>
      {c.text}
    </span>
  );
}
