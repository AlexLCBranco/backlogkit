// The owner's reason dropdown for one idea (BL-17), used on the Ideas page and in the health line (BL-37).
import { useState } from 'react';
import { WHY_GROUPS, type BoardIdea } from './board';
import { useOwner } from './owner';

/** The owner's reason dropdown (BL-17): one commit setting the idea's [why: …] tag; "No reason yet" removes it. */
export function ReasonSelect({ bi, pick = false }: { bi: BoardIdea; pick?: boolean }) {
  const o = useOwner();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const id = bi.idea.id;
  if (!o.unlocked || !id) return null;
  return (
    <>
      <select
        className="reason"
        aria-label={`Reason for ${id}`}
        data-testid="reason"
        value={pick ? '' : (bi.idea.why ?? 'none')}
        disabled={busy}
        onChange={async (e) => {
          const why = e.target.value;
          setBusy(true);
          setErr(null);
          const error = await o.move(bi.repo === null ? { action: 'reason', repo: '', id, why, from: 'unassigned' } : { action: 'reason', repo: bi.repo, id, why });
          setBusy(false);
          setErr(error);
        }}
      >
        {pick && (
          <option value="" disabled>
            pick a reason…
          </option>
        )}
        {WHY_GROUPS.map((g) => (
          <option key={g.key} value={g.key} title={g.hint}>{g.label}</option>
        ))}
      </select>
      {err && <span className="error move-error" role="alert" data-testid="move-error">{err}</span>}
    </>
  );
}
