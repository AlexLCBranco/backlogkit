// BL-47: the Going public page. One box per project with a GO_PUBLIC.md: its public name, its status line, how many
// steps are left, the open steps (each starting with who does it), then the done ones and the notes, folded. Read only.
import { Fragment, type ReactNode } from 'react';
import { EMPTY_GO_PUBLIC, NO_STEPS, doneSteps, goingPublic, openSteps, stepsLeft } from './goPublic';
import type { Data, GoPublic, GoPublicStep, Project } from './types';

const DASH = '—';

/** `code` spans as <code>; everything else as plain text. */
function inline(text: string): ReactNode {
  return text.split(/(`[^`]+`)/).map((part, i) => (/^`[^`]+`$/.test(part) ? <code key={i}>{part.slice(1, -1)}</code> : <Fragment key={i}>{part}</Fragment>));
}

function Step({ s }: { s: GoPublicStep }) {
  return (
    <li data-testid={s.done ? 'gp-done-step' : 'gp-step'}>
      {s.who && <span className={`gp-who${s.who === 'You' ? ' gp-who-you' : ''}`} data-testid="gp-who">{s.who}</span>} {inline(s.text)}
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

function Box({ p, g }: { p: Project; g: GoPublic }) {
  const open = openSteps(g);
  const done = doneSteps(g);
  return (
    <article className="gp-box" data-testid={`gp-${p.repo}`}>
      <h2 className="gp-name">
        <span data-testid="gp-repo">{p.repo}</span>
        <span className="gp-public muted"> → public name: <span data-testid="gp-public-name">{g.publicName ?? DASH}</span></span>
      </h2>
      <p className="gp-status" data-testid="gp-status">Status: {g.status ? inline(g.status) : DASH}</p>
      {g.hasSteps ? (
        <>
          <p className={`gp-left${open.length ? '' : ' gp-ready'}`} data-testid="gp-left">{stepsLeft(g)}</p>
          {open.length > 0 && <ol className="gp-steps" data-testid="gp-open">{open.map((s, i) => <Step key={i} s={s} />)}</ol>}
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

/** `data` must already be the living projects (App's View passes it so): a dead project is never here. */
export function GoPublicPage({ data }: { data: Data }) {
  const list = goingPublic(data);
  return (
    <section className="go-public" data-testid="go-public">
      <p className="muted gp-intro">The steps left before each site can be shown to strangers. “You” means a step only you can do. Steps are ticked in Claude chat.</p>
      {list.length ? list.map((p) => <Box key={p.repo} p={p} g={p.goPublic} />) : <p className="muted" data-testid="gp-empty">{EMPTY_GO_PUBLIC}</p>}
    </section>
  );
}
