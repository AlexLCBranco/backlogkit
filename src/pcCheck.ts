// BL-58: the line in the Run list box that says whether the PC is ready for the runner, from the runner's last check
// (RUNNER_CHECK.md, in the /api/projects answer). It is the last thing the runner reported, never a live view, and it
// always says when that was.
import type { RunnerCheck } from '../lib/runner-check.mjs';
import { SELF_REPO } from './runList';

export const CHECK_COMMAND = 'scripts\\build-runner.cmd --check';
export const PC_NO_CHECK = `The PC has not been checked yet. Run ${CHECK_COMMAND}, or just start a run.`;
export const PC_NOT_LIVE = "the runner's last report, not live";

// BL-59: the Start button. The link opens the PC's registered link type; nothing in it reaches the runner.
export const START_LINK = 'backlogkit-runner:start';
export const INSTALL_COMMAND = 'scripts\\build-runner.cmd --install-button';
export const START_ONLY_HERE = 'Works only on the PC where the runner is set up.';
export const START_ASKED = "Asked your PC to start the runner. Your browser asks first: choose Open. A window opens on the PC. This page can't see whether it started.";
/** BL-90: the words with the button while the runner's last report says it is working (it may have been cut off since). */
export const START_AGAIN = 'PC went off or the window was closed? Start it again. If a run is still going, nothing happens.';
export const START_EMPTY = 'The run list is empty.';
export const START_HOW = `Want a Start button here? Run ${INSTALL_COMMAND} once on your PC.`;

const DAY = 86_400_000;
const hm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "today 21:40", "yesterday 21:40", or past 24 hours "2 days ago" (old: shown as a warning). */
export function checkedWhen(checkedAt: string, now = new Date()): { text: string; old: boolean } {
  const at = new Date(checkedAt);
  const age = now.getTime() - at.getTime();
  if (age > DAY) {
    const days = Math.max(1, Math.floor(age / DAY));
    return { text: `${days} ${days === 1 ? 'day' : 'days'} ago`, old: true };
  }
  return { text: `${dayStart(at) < dayStart(now) ? 'yesterday' : 'today'} ${hm(at)}`, old: false };
}

/** BL-79: why the runner skips a repo at first and looks at it again at the end of the run. */
const LOOKS_AGAIN: Partial<Record<string, string>> = { dirty: 'changes not committed', branch: 'not on main' };

/** files: BL-64, a not-committed folder's changed files (with "and N more"), shown under the line after filesHead. */
export interface PcLine { text: string; warn: boolean; files?: string[]; filesHead?: string }

/** BL-64: the words above a not-committed folder's files. */
export const filesHead = (repo: string) => `Commit or remove these changed files in ${repo}, and the runner builds it in its turn:`;

/**
 * The box's PC lines for the repos on the run list now: one "ready" line, or one warning line per repo with a problem
 * (not ready, or not covered by the last check). No check yet: the no-check line.
 */
export function pcLines(check: RunnerCheck | null | undefined, listRepos: string[], now = new Date()): PcLine[] {
  if (!check) return [{ text: PC_NO_CHECK, warn: true }];
  const when = checkedWhen(check.checkedAt, now);
  const at = `checked ${when.text}`;
  const repos = [...new Map(listRepos.filter((r) => r.toLowerCase() !== SELF_REPO).map((r) => [r.toLowerCase(), r])).values()];
  const problems: PcLine[] = [];
  for (const repo of repos) {
    const r = check.repos.find((x) => x.repo.toLowerCase() === repo.toLowerCase());
    if (!r) problems.push({ text: `${repo}: not checked yet. Run the check. · last ${at}`, warn: true });
    else if (r.state !== 'ready' && r.state !== 'own') {
      const files = r.files?.length ? [...r.files, ...(r.more ? [`and ${r.more} more`] : [])] : null;
      problems.push({ text: LOOKS_AGAIN[r.state] ? `${repo}: ${LOOKS_AGAIN[r.state]}, the runner will skip it and look again at the end · ${at}` : `PC not ready: ${repo}: ${r.reason ?? 'the runner could not say why'} · ${at}`, warn: true, ...(files ? { files, filesHead: filesHead(r.repo) } : {}) });
    }
  }
  if (problems.length) return problems;
  return [{ text: repos.length ? `PC ready for every repo on the list · ${at}` : `PC checked ${when.text} · the run list is empty`, warn: when.old }];
}
