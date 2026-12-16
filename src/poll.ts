// BL-62: while the build runner reports it is working, the page asks for news on its own: at most one request a
// minute (the /api/projects request it already makes), and none while the tab is hidden. Back on the tab after a
// minute or more: one request at once.
import type { Data } from './types';

type Doc = Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'>;

/** Calls `ask` every `ms` while the tab is visible; returns the stop function. */
export function startPolling(ask: () => void, ms: number, doc: Doc = document, now: () => number = Date.now): () => void {
  let last = now();
  let timer: ReturnType<typeof setInterval> | null = null;
  const due = () => {
    if (doc.hidden || now() - last < ms - 1_000) return;
    last = now();
    ask();
  };
  const start = () => {
    if (!timer) timer = setInterval(due, ms);
  };
  const stop = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };
  const onVisible = () => {
    if (doc.hidden) return stop();
    due();
    start();
  };
  if (!doc.hidden) start();
  doc.addEventListener('visibilitychange', onVisible);
  return () => {
    stop();
    doc.removeEventListener('visibilitychange', onVisible);
  };
}

/**
 * What a poll takes from a fresh answer: only the runner's status and check, and only when they are newer than what
 * the page has. The lists stay as they are, so a cached answer can never undo a change the owner just saved.
 */
export function takeNews(d: Data, fresh: Data): Data {
  const newer = (a: string | undefined, b: string | undefined) => !!a && (!b || Date.parse(a) >= Date.parse(b));
  const status = newer(fresh.runnerStatus?.updatedAt, d.runnerStatus?.updatedAt) ? fresh.runnerStatus : d.runnerStatus;
  const check = newer(fresh.runnerCheck?.checkedAt, d.runnerCheck?.checkedAt) ? fresh.runnerCheck : d.runnerCheck;
  return status === d.runnerStatus && check === d.runnerCheck ? d : { ...d, runnerStatus: status, runnerCheck: check };
}
