# Feature backlog — backlogkit

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Specs are written here from Claude chat. Item IDs are BL-1 and up: a new item takes the highest BL number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BL is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

General rules for every item: one item at a time, stop and report after each (what changed in one or two lines, test
results in one line). Everything automatable is tested automatically; no manual checklists.

## Ready

### BL-59 — A "Start the runner" button in the Run list box
**In short:** The Run list box gets a "Start the runner" button: one click (and "Open" in the browser's question) starts the run on your PC, so you no longer go find build-runner.cmd in the folder.
**Batch:** B

From Claude chat, 2026-12-15 (the owner, looking at the Run list box: "shouldnt that button be built in backlogkit somehow"; on how: "whatever u suggest man as long as it doesnt break or make my shit lag"). A web page cannot start a program on a PC by itself, so the PC needs a one-time setup. Chosen: a Windows link type (no program running in the background). Not chosen: a watcher program that starts with Windows and asks the site for a "start" flag (I-2 in IDEAS.md).

- One-time setup on the PC: `scripts\build-runner.cmd --install-button`. It registers the link type `backlogkit-runner:` for this Windows user only (HKCU\Software\Classes, no admin rights) to run this repo's `scripts\build-runner.cmd`. `--remove-button` takes it out again. Both end with one plain sentence saying what they did. Say both in the .cmd's comment and in README.
- Safety: the registered command is fixed. Nothing from the link is passed on (no `%1`), so no web page can hand the runner an option or a path. Any page could open the link, so the browser's own "Open?" question stays the guard; never tell the owner to tick "always allow".
- Never two runs at once: a start while a run is going starts nothing and says "A run is already going." in its window (a lock file that a crashed run does not leave stuck: it names the process, and a lock whose process is gone is ignored). This holds for a double-click on the .cmd too.
- Nothing may slow the PC or the site down: nothing is installed that runs in the background or at Windows start, the site asks nothing extra of the server (Vercel budget), and the button is a plain link.
- The site: the runner's check (BL-58, `RUNNER_CHECK.md`) also says whether the button is set up on that PC. The site cannot know it any other way.
  - set up: the Run list box shows the button "Start the runner" next to BL-57's sentence. It opens `backlogkit-runner:start`. After the click, one line: "Asked your PC to start the runner. Your browser asks first: choose Open. A window opens on the PC. This page can't see whether it started."
  - not set up, or no check yet: no button; one line with what to do: "Want a Start button here? Run `scripts\build-runner.cmd --install-button` once on your PC." The line about double-clicking build-runner.cmd stays.
  - Run list empty: the button is greyed out and says why ("The run list is empty.").
  - Under the button, small: "Works only on the PC where the runner is set up."
- BL-45 / BL-50 hold here too: the batch boxes stay on the first screen.

Tests (automatic): setup writes and `--remove-button` removes the link type (under a test-only name, never the real one), the registered command has no `%1` and points at this repo's .cmd; a second start while a run is going starts no session, and a lock left by a dead process is ignored (stand-in claude, throwaway repos); the check file says set up / not set up; the site shows the button only when the check says set up, the link is exactly `backlogkit-runner:start`, the text after a click, the "not set up" line, the greyed-out button on an empty list; no extra request to the server. By hand, once (the browser's question cannot be automated): click the button and choose Open.
**Estimate:** build ~30–45 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")

### BL-56 — BacklogKit shows what the build runner's last run did
**In short:** After a run, BacklogKit shows it: which batches were built, which one stopped and what the session said, and what was never reached, so you don't have to read the black window.

From the owner's rule of 2026-12-15 ("the runner and backlogkit go hand in hand"); he has not asked for this yet, so it waits for his "go". Today the run's summary exists only in the runner's window and a log file on the PC; the site can't see a run at all.

What it would be: when a run ends (and after each batch), the runner saves its summary to this repo on GitHub as `RUNS.md` (newest first, last 5 runs kept): start and end time, model and effort, and one line per batch: built (version, minutes), skipped (why), stopped (the session's last words), not reached. This is the one thing the runner pushes; a commit that only changes `RUNS.md` must not redeploy the site. The site shows the newest run in a "Last run" box above "Will be built next" ("Last run: today 11:07 to 12:40 · built 3 batches · stopped at selfchat Batch A"), each line opening the session's words; a stopped batch shows the same text on its batch box. While a run is going the box says "Running since 11:07 · now on gauntlet Batch N" from the last saved line, and says plainly that this is the last thing the runner reported, not a live view.

Tests (automatic): the runner writes the file's lines for built, skipped, stopped and not reached (stand-in claude, throwaway repos); only 5 runs kept; the site shows the newest run, a stopped batch's words, and the "last reported" wording; no `RUNS.md` → no box.
**Estimate:** build ~30–45 min · suite ~5 min

