// A small always-visible copy icon (BL-3). Copies `text` with the Clipboard API; the icon turns into a checkmark for
// about 1.5 s. Inside a <summary> it never toggles the row (preventDefault + stopPropagation).
import { useEffect, useRef, useState } from 'react';

export const COPIED_MS = 1500;

const CopyIcon = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <rect x="5" y="5" width="9" height="9" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
    <path d="M3.5 11H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);
const CheckIcon = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      className={`copy${copied ? ' copied' : ''}`}
      aria-label={label}
      title={label}
      data-copied={copied || undefined}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setCopied(false), COPIED_MS);
        });
      }}
    >
      {copied ? <CheckIcon /> : <CopyIcon />}
    </button>
  );
}

/**
 * BL-25: what to type in a new Claude Code chat, shown as text on a button ("Build the backlog."). A click copies it;
 * the button says "Copied" for a moment. BL-36: `copy` is the longer text it copies (the batch and its IDs).
 * BL-86: `help` is said first in its hover.
 */
export function CopyMessage({ text, copy = text, repo, help, testId = 'copy-message' }: { text: string; copy?: string; repo: string; help?: string; testId?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const what = copy === text ? `Copy “${text}”, then paste it in a new Claude Code chat in ${repo}` : `Copies: ${copy} Paste it in a new Claude Code chat in ${repo}.`;
  const label = help ? `${help}\n\n${what}` : what;
  return (
    <button
      type="button"
      className={`copy-msg${copied ? ' copied' : ''}`}
      data-testid={testId}
      data-message={copy}
      data-copied={copied || undefined}
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void navigator.clipboard.writeText(copy).then(() => {
          setCopied(true);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setCopied(false), COPIED_MS);
        });
      }}
    >
      {copied ? <CheckIcon /> : <CopyIcon />}
      <span>{copied ? 'Copied' : text}</span>
    </button>
  );
}
