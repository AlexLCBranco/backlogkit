// BL-41: "Added today: 27 in 3 projects" on top of Home, next to the lists health line. It opens the list of those
// items by project, so the owner counts them against what he sent to the chat. Each project's card has its own line.
// The counting is done on the server from the last daily snapshot (lib/added.mjs): no extra requests here.
import type { MouseEvent } from 'react';
import { NavLink } from './App';
import { ADDED_HELP, ADDED_UNKNOWN, IDEAS_UNKNOWN, SNAPSHOT_RUN, STALE_TEXT, addedLine, addedView, projectAddedLine, sinceText, staleSnapshot } from './added';
import type { SortKey } from './sort';
import type { AddedToday as Added, Data, Project } from './types';

function AddedList({ repo, added, sort }: { repo: string; added: Added; sort?: SortKey }) {
  const id = (text: string) =>
    sort ? (
      <NavLink className="id" testId="added-id" to={{ page: 'board', p: [], q: `${repo} ${text}`, sort }}>
        {text}
      </NavLink>
    ) : (
      <span className="id" data-testid="added-id">{text}</span>
    );
  return (
    <>
      {added.items.length > 0 && (
        <ul className="added-items">
          {added.items.map((i) => (
            <li key={i.id} data-testid="added-item">
              {id(i.id)} — {i.title}
              {i.where === 'built' && <span className="tag added-built" data-testid="added-built" title="Already built">built</span>}
            </li>
          ))}
        </ul>
      )}
      {!!added.ideas?.length && (
        <>
          <p className="muted added-ideas-head" data-testid="added-ideas-head">Ideas · {added.ideas.length}</p>
          <ul className="added-items">
            {added.ideas.map((i) => (
              <li key={i.id} data-testid="added-idea">
                <span className="id">{i.id}</span> — {i.title}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** The Home line. Hidden when nothing was added and nothing is unknown. */
export function AddedToday({ data, selected, sort, now }: { data: Data; selected: string[]; sort: SortKey; now: Date }) {
  const v = addedView(data, selected);
  const fix = (
    <>
      <a href={SNAPSHOT_RUN} target="_blank" rel="noreferrer" data-testid="added-fix">Make a new copy</a>{' '}
      <span className="muted">(opens GitHub: press “Run workflow”)</span>
    </>
  );
  if (!v.readable)
    return (
      <p className="added added-unknown" role="alert" data-testid="added-today" data-no-marquee>
        ⚠ {ADDED_UNKNOWN}: this morning’s copy of every list could not be read.{' '}
        {fix}
      </p>
    );
  const unknown = (
    <>
      {v.unknown.length > 0 && <p className="muted added-note" data-testid="added-unknown">{ADDED_UNKNOWN} for: {v.unknown.join(', ')}. Their lists could not be read.</p>}
      {v.ideasUnknown && <p className="muted added-note" data-testid="added-ideas-unknown">{IDEAS_UNKNOWN}</p>}
    </>
  );
  const line = addedLine(v);
  if (!line) return v.unknown.length || v.ideasUnknown ? <div className="added" data-testid="added-today" data-no-marquee>{unknown}</div> : null;
  return (
    <details className="added added-some" data-testid="added-today" data-no-marquee>
      <summary data-testid="added-line">{line}</summary>
      <p className="muted added-since" data-testid="added-since">{sinceText(v.since, now)}</p>
      {staleSnapshot(v.since, now) && (
        <p className="added-stale" role="alert" data-testid="added-stale">
          ⚠ {STALE_TEXT} {fix}
        </p>
      )}
      <p className="muted added-help" data-testid="added-help">ⓘ {ADDED_HELP}</p>
      {v.groups.map((g) => (
        <div key={g.repo} className="added-group" data-testid="added-group" data-repo={g.repo}>
          <h3>
            {g.repo} <span className="muted">· {g.added.items.length}</span>
          </h3>
          <AddedList repo={g.repo} added={g.added} sort={sort} />
        </div>
      ))}
      {unknown}
    </details>
  );
}

/** A project card's own line, opening its own list (nothing when 0; a plain sentence when it can't be told). */
export function CardAdded({ p, now }: { p: Project; now?: Date }) {
  const line = projectAddedLine(p);
  const stay = (e: MouseEvent) => e.stopPropagation(); // the card itself is a link to the project's board
  if (line === null) return p.error ? null : <p className="muted card-added" data-testid="card-added">{ADDED_UNKNOWN}.</p>;
  if (!line || !p.addedToday) return null;
  return (
    <details className="card-added" data-testid="card-added" onClick={stay}>
      <summary data-testid="card-added-line">{line}</summary>
      <p className="muted added-since">{sinceText(p.addedToday.since, now ?? new Date())}</p>
      <AddedList repo={p.repo} added={p.addedToday} />
    </details>
  );
}
