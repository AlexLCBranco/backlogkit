// BL-44: the Graveyard page. One tombstone per dead project; clicking one opens its lists below it, read only
// (no copy button, no move, no reason picker, no "Started").
import { useState } from 'react';
import { EMPTY_GRAVEYARD, deadProjects, tombCounts } from './graveyard';
import type { Data, Project } from './types';

const DASH = '—';
const dash = (v: string | null | undefined) => (v ? v : DASH);

function Lists({ p }: { p: Project }) {
  const planned = p.planned.filter((s) => s.kind !== 'other').flatMap((s) => s.items);
  const built = p.built.flatMap((d) => d.items.map((i) => ({ ...i, date: d.date })));
  return (
    <div className="tomb-lists" data-testid="tomb-lists">
      <h3>Planned <span className="muted">{planned.length}</span></h3>
      {planned.length ? (
        <ul>
          {planned.map((i, n) => (
            <li key={n} data-testid="tomb-planned">
              {i.id && <span className="id">{i.id}</span>} {i.title}
              {i.short && <div className="muted">{i.short}</div>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Nothing.</p>
      )}
      <h3>Built <span className="muted">{built.length}</span></h3>
      {built.length ? (
        <ul>
          {built.map((i, n) => (
            <li key={n} data-testid="tomb-built">
              {i.id && <span className="id">{i.id}</span>} {i.title} <span className="muted">{i.date}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Nothing.</p>
      )}
      <h3>Ideas <span className="muted">{p.ideas.length}</span></h3>
      {p.ideas.length ? (
        <ul>
          {p.ideas.map((i, n) => (
            <li key={n} data-testid="tomb-idea">
              {i.id && <span className="id">{i.id}</span>} {i.text}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Nothing.</p>
      )}
    </div>
  );
}

function Tombstone({ p }: { p: Project }) {
  const [open, setOpen] = useState(false);
  return (
    <article className={`tomb${open ? ' tomb-open' : ''}`} data-testid={`tomb-${p.repo}`}>
      <button type="button" className="tomb-stone" aria-expanded={open} onClick={() => setOpen(!open)} title={open ? 'Hide its lists' : 'Show its lists (read only)'} data-testid="tomb-open">
        <span className="tomb-icon" aria-hidden="true">🪦</span>
        <span className="tomb-name">{p.repo}</span>
        <span className="tomb-line" data-testid="tomb-killed">Killed by: {dash(p.killedBy)}</span>
        <span className="tomb-line" data-testid="tomb-died">Died: {dash(p.diedOn)}</span>
        <span className="tomb-line muted" data-testid="tomb-desc">{dash(p.description)}</span>
        <span className="tomb-line" data-testid="tomb-counts">{p.error ? DASH : tombCounts(p)}</span>
        <span className="tomb-hint muted">{open ? 'Click to hide its lists.' : 'Click to see its lists.'}</span>
      </button>
      {open && <Lists p={p} />}
    </article>
  );
}

export function GraveyardPage({ data }: { data: Data }) {
  const dead = deadProjects(data);
  return (
    <section className="graveyard" data-testid="graveyard">
      {dead.length ? dead.map((p) => <Tombstone key={p.repo} p={p} />) : <p className="muted" data-testid="graveyard-empty">{EMPTY_GRAVEYARD}</p>}
    </section>
  );
}
