// The box the owner types in ("Your turn" answers, BL-16; "Something else…" on the Public vs private page, BL-88). Enter
// sends, Shift+Enter is a new line (BL-70). A failed send says why and keeps the words.
import { useRef, useState } from 'react';

export function AnswerForm({ label, start = '', empty, onSend, onCancel }: { label: string; start?: string; /** Said when nothing was typed. */ empty: string; /** Resolves to an error text, or null when it is saved. */ onSend: (text: string) => Promise<string | null>; onCancel: () => void }) {
  const [text, setText] = useState(start);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false); // BL-70: a second Enter while it is sending does nothing
  return (
    <form
      className="answer-form"
      data-testid="answer-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (sending.current) return;
        if (!text.trim()) return setErr(empty);
        sending.current = true;
        setBusy(true);
        setErr(null);
        const error = await onSend(text);
        sending.current = false;
        setBusy(false);
        setErr(error); // on success the caller has taken this form away
      }}
    >
      <textarea
        aria-label={label}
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
      <button type="button" className="cancel" onClick={onCancel} disabled={busy}>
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
