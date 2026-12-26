// BL-47: the Going public page. One box per project with a GO_PUBLIC.md: its public name, its status line, how many
// steps are left, the open steps (each starting with who does it), then the done ones and the notes, folded. Read only.
// BL-53: the owner's open steps come first ("Waiting on you"), then "Build steps"; a step with a "[notes: <heading>]"
// tag gets its own "Why / details" fold with that one notes section.
import { Fragment, type ReactNode } from 'react';
import { EMPTY_GO_PUBLIC, NO_STEPS, buildOpenSteps, doneSteps, goingPublic, missingSection, myOpenSteps, openSteps, stepsLeft, waitingOnYou } from './goPublic';
import type { Data, GoPublic, GoPublicStep, Project } from './types';
import { isReadable } from './Sites';

const DASH = '—';

/** `code` spans as <code>; everything else as plain text. */
function inline(text: string): ReactNode {
  return text.split(/(`[^`]+`)/).map((part, i) => (/^`[^`]+`$/.test(part) ? <code key={i}>{part.slice(1, -1)}</code> : <Fragment key={i}>{part}</Fragment>));
}

function Step({ s }: { s: GoPublicStep }) {
  return (
    <li data-testid={s.done ? 'gp-done-step' : 'gp-step'}>
      {s.who && <span className={`gp-who${s.who === 'You' ? ' gp-who-you' : ''}`} data-testid="gp-who">{s.who}</span>} {inline(s.text)}
      {s.notes !== undefined && !s.section && <span className="muted" data-testid="gp-section-missing"> {missingSection(s.notes)}</span>}
      {s.section && (
        <details className="gp-fold gp-why" data-testid="gp-why">
          <summary>Why / details</summary>
          <Notes text={s.section} />
        </details>
      )}
    </li>
  );
}

/** The notes as written: "##" headings, "- " bullets and paragraphs, nothing else read into them. */
function Notes({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) out.push(<ul key={out.length}>{bullets.map((b, i) => <li key={i}>{inline(b)}</li>)}</ul>);
    bullets = [];
  };
  for (const line of text.split('\n')) {
    const h = line.match(/^#{2,6}\s+(.*)$/);
    const b = line.match(/^\s*[-*]\s+(.*)$/);
    if (b) {
      bullets.push(b[1]!);
      continue;
    }
    flush();
    if (h) out.push(<h4 key={out.length}>{inline(h[1]!)}</h4>);
    else if (line.trim()) out.push(<p key={out.length}>{inline(line.trim())}</p>);
  }
  flush();
  return <div className="gp-notes-body">{out}</div>;
}

function Box({ p, g, onSites }: { p: Project; g: GoPublic; onSites?: (repo: string) => void }) {
  const open = openSteps(g);
  const mine = myOpenSteps(g);
  const build = buildOpenSteps(g);
  const done = doneSteps(g);
  return (
    <article className="gp-box" data-testid={`gp-${p.repo}`}>
      <h2 className="gp-name">
        <span data-testid="gp-repo">{p.repo}</span>
        <span className="gp-public muted"> → public name: <span data-testid="gp-public-name">{g.publicName ?? DASH}</span></span>
      </h2>
      <p className="gp-status" data-testid="gp-status">Status: {g.status ? inline(g.status) : DASH}</p>
      {onSites && (
        <p className="gp-sites">
          <a href="#/projects" data-testid="gp-sites" onClick={(e) => (e.preventDefault(), onSites(p.repo))}>
            {sitesLinkText(p)}
          </a>
        </p>
      )}
      {g.hasSteps ? (
        <>
          <p className={`gp-left${open.length ? '' : ' gp-ready'}`} data-testid="gp-left">{stepsLeft(g)}</p>
          {mine.length > 0 && (
            <div className="gp-group gp-mine" data-testid="gp-mine">
              <h3 className="gp-group-title">Waiting on you ({mine.length})</h3>
              <ol className="gp-steps">{mine.map((s, i) => <Step key={i} s={s} />)}</ol>
            </div>
          )}
          {build.length > 0 && (
            <div className="gp-group" data-testid="gp-build">
              <h3 className="gp-group-title">Build steps ({build.length})</h3>
              <ol className="gp-steps">{build.map((s, i) => <Step key={i} s={s} />)}</ol>
            </div>
          )}
          {done.length > 0 && (
            <details className="gp-fold" data-testid="gp-done">
              <summary>Done ({done.length})</summary>
              <ul className="gp-steps gp-steps-done">{done.map((s, i) => <Step key={i} s={s} />)}</ul>
            </details>
          )}
        </>
      ) : (
        <p className="muted" data-testid="gp-no-steps">{NO_STEPS}</p>
      )}
      {g.notes && (
        <details className="gp-fold" data-testid="gp-notes">
          <summary>Notes</summary>
          <Notes text={g.notes} />
        </details>
      )}
    </article>
  );
}

/** BL-60: the Going public box's link to the project's card, where its private and public sites are listed. */
export function sitesLinkText(p: Project): string {
  if (!p.sites && p.twoSites) return 'Two sites: what each one has is not written yet. See its card →';
  if (!p.sites) return 'One site so far. See it on its card →';
  if (!isReadable(p.sites)) return 'Its SITES.md could not be read. See its card →';
  return 'Private and public site: what each one has →';
}

/** `data` must already be the living projects (App's View passes it so): a dead project is never here. */
export function GoPublicPage({ data, onSites }: { data: Data; onSites?: (repo: string) => void }) {
  const list = goingPublic(data);
  const waiting = waitingOnYou(list);
  return (
    <section className="go-public" data-testid="go-public">
      <p className="muted gp-intro">The steps left before each site can be shown to strangers. “You” means a step only you can do. Steps are ticked in Claude chat.</p>
      {waiting && <p className="gp-waiting" data-testid="gp-waiting">{waiting}</p>}
      {list.length ? list.map((p) => <Box key={p.repo} p={p} g={p.goPublic} onSites={onSites} />) : <p className="muted" data-testid="gp-empty">{EMPTY_GO_PUBLIC}</p>}
    </section>
  );
}
