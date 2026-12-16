import type { RunList } from './run-list.mjs'
import type { RunnerCheck } from './runner-check.mjs'
import type { RunnerStatus } from './runner-status.mjs'
import type { AddedToday } from './added.mjs'
import type { GoPublic } from './go-public.mjs'
import type { BuiltDay, Counts, Idea, Section, SuiteRecord } from './lists.mjs'

export const OWNER: string
export const SELF: string
export const FILES: { backlog: string; built: string; ideas: string }
export const UNASSIGNED: string

export interface LoadedProject {
  repo: string
  description: string | null
  url: string | null
  status: string | null
  devices: string[] | null
  inProjectsJson: boolean
  github: { url: string; private: boolean; pushedAt: string | null; createdAt: string | null; defaultBranch: string | null; archived: boolean } | null
  backlogChangedAt: string | null
  warning: string | null
  error: string | null
  files: { backlog: boolean; built: boolean; ideas: boolean }
  noFiles: boolean
  planned: Section[]
  built: BuiltDay[]
  ideas: Idea[]
  latestVersion: string | null
  latestBuiltDate: string | null
  suite: SuiteRecord | null
  /** BL-47: GO_PUBLIC.md, read; null = the repo has none. */
  goPublic: GoPublic | null
  /** BL-41: what was added to its lists since the last daily snapshot; null = can't tell. */
  addedToday: AddedToday | null
  /** BL-37: the repo's item ID letters ("BL"), or null. */
  prefix: string | null
  /** BL-40: the highest item number the repo's lists name (0 when it declares no ID letters). */
  highest: number
  /** BL-40: IDs that are fine in no list: FEATURE_BACKLOG.md's "Dropped:" line, and BUILT.md's "### Internal" lines. */
  dropped: string[]
  /** BL-48: the IDs FEATURE_BACKLOG.md writes where an item starts (list health: one not read as an item is a problem). */
  written: string[]
  /** BL-38: the parser threw on this repo's lists (the message), else null. */
  parseError: string | null
  counts: Counts
}

export interface Loaded { generatedAt: string; tokenSet: boolean; owner: string; problems: string[]; unassigned: { file: boolean; ideas: Idea[] }; runList: { file: boolean } & RunList; runnerCheck: RunnerCheck | null; runnerStatus: RunnerStatus | null; snapshot: { readable: boolean; ideas: boolean; since: string | null }; projects: LoadedProject[] }

export function makeGithub(opts?: { token?: string; fetchImpl?: typeof fetch }): {
  repos(): Promise<Array<{ name: string; html_url: string; private: boolean; pushed_at?: string; created_at?: string; default_branch?: string; archived?: boolean }>>
  lastCommitDate(repo: string, path: string, ref?: string | null): Promise<string | null>
  file(repo: string, path: string, ref?: string | null): Promise<string | null>
}
export function compareProjects(a: LoadedProject, b: LoadedProject): number
export function parseProjectsJson(text: string): Array<{ repo: string; description?: string | null; url?: string | null; status?: string | null; devices?: string[] | null }>
export function loadAll(opts?: { token?: string; fetchImpl?: typeof fetch; now?: () => Date }): Promise<Loaded>
export const REPORTS: string
export const REPORTS_KEPT: number
