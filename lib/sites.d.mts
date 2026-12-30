export const SITES: string
export interface Sites { private: string | null; public: string | null; privateOnly: string[]; publicOnly: string[]; /** BL-82; null = the file has no "Different on each site" heading. */ different: string[] | null; /** BL-88: a line → its id, for the lines that have one. */ ids?: Record<string, string>; error: null }
export interface SitesError { error: { line: number; why: string } }
export type SitesFile = Sites | SitesError
export function parseSites(text: string | null | undefined): SitesFile | null
export type SitesLine = 'both' | 'private' | 'public' | 'bad'
export function parseSitesLine(body: string | null | undefined): SitesLine | null
