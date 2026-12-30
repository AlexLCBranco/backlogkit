// What /api/projects answers (lib/github.mjs: loadAll).
import type { AddedToday } from '../lib/added.mjs';
import type { GoPublic } from '../lib/go-public.mjs';
import type { Chain } from '../lib/chain.mjs';
import type { SitesFile } from '../lib/sites.mjs';
import type { RunList } from '../lib/run-list.mjs';
import type { RunnerCheck } from '../lib/runner-check.mjs';
import type { RunnerStatus } from '../lib/runner-status.mjs';
import type { BuiltDay, Counts, Idea, Report, Section, SuiteRecord } from '../lib/lists.mjs';

export type { GoPublic, GoPublicStep } from '../lib/go-public.mjs';
export type { Sites, SitesError, SitesFile, SitesLine } from '../lib/sites.mjs';
export type { AddedToday, AddedItem, AddedIdea } from '../lib/added.mjs';
export type { Report, Why, BlockedNote, BuiltDay, BuiltItem, Counts, Duration, Estimate, Idea, PlannedItem, Section, SuiteRecord } from '../lib/lists.mjs';

export interface Project {
  repo: string;
  description: string | null;
  url: string | null;
  status: string | null;
  devices: string[] | null;
  /** BL-44: status "dead" only: what killed it, and when (YYYY-MM-DD). null = nobody wrote it. */
  killedBy?: string | null;
  diedOn?: string | null;
  inProjectsJson: boolean;
  github: { url: string; private: boolean; pushedAt: string | null; createdAt: string | null; defaultBranch: string | null; archived: boolean } | null;
  backlogChangedAt: string | null;
  warning: string | null;
  error: string | null;
  files: { backlog: boolean; built: boolean; ideas: boolean };
  noFiles: boolean;
  planned: Section[];
  built: BuiltDay[];
  ideas: Idea[];
  latestVersion: string | null;
  latestBuiltDate: string | null;
  /** BUILT.md header's measured suite times (BL-8). */
  suite: SuiteRecord | null;
  /** BL-30: REPORTS.md's newest reports (none when the repo has no such file). */
  reports: Report[];
  /** BL-87: the newest chain (one chat building batch after batch) in REPORTS.md; null = none. */
  chain?: Chain | null;
  /** BL-47: GO_PUBLIC.md, read; null = the repo has none (it is then not on the Going public page). */
  goPublic?: GoPublic | null;
  /** BL-60: SITES.md, read; null or missing = the repo has none (one site: its projects.json link). */
  sites?: SitesFile | null;
  /** BL-82: projects.json says it has a private and a public site, also while it has no SITES.md. */
  twoSites?: boolean;
  /** BL-41: what was added to its lists since the last daily snapshot; null = can't tell. */
  addedToday?: AddedToday | null;
  /** BL-37: the repo's item ID letters ("BL"), or null. */
  prefix: string | null;
  /** BL-40: the highest item number the repo's lists name (0 when it declares no ID letters). */
  highest: number;
  /** BL-40: IDs that are fine in no list: FEATURE_BACKLOG.md's "Dropped:" line, and BUILT.md's "### Internal" lines. */
  dropped: string[];
  /** BL-48: the IDs FEATURE_BACKLOG.md writes where an item starts (list health: one not read as an item is a problem). */
  written: string[];
  /** BL-38: the parser threw on this repo's lists (the message), else null. */
  parseError: string | null;
  counts: Counts;
}

export interface Data {
  generatedAt: string;
  tokenSet: boolean;
  owner: string;
  problems: string[];
  /** UNASSIGNED_IDEAS.md in this repo (BL-7): file = it exists. */
  unassigned: { file: boolean; ideas: Idea[] };
  /** BL-41: the last daily snapshot: readable = the plan and built files were read; ideas = so was ALL_IDEAS.md; since = its commit time. */
  snapshot?: { readable: boolean; ideas: boolean; since: string | null };
  /** BL-55: RUN_LIST.md here: the batches the build runner builds, in order. Missing on old answers = empty. */
  runList?: { file: boolean } & RunList;
  /** BL-58: the build runner's last check of the PC (RUNNER_CHECK.md); null = never checked. */
  runnerCheck?: RunnerCheck | null;
  /** BL-62: what the build runner last reported about its run (RUNNER_STATUS.md); null = no file. */
  runnerStatus?: RunnerStatus | null;
  projects: Project[];
  /** One-click moves are set up on the server (BL-11: OWNER_PASSWORD and GITHUB_WRITE_TOKEN). */
  canMove?: boolean;
}
