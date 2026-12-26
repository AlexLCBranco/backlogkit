export const VERSION_TTL_MS: number
export interface SiteVersions { private: string | null; public: string | null }
export function versionUrl(site: string): string
export function readVersion(site: string, fetchImpl?: typeof fetch): Promise<string | null>
export function versionReader(opts?: { fetchImpl?: typeof fetch; now?: () => number }): (site: string) => Promise<string | null>
export function loadVersions(opts?: { token?: string; fetchImpl?: typeof fetch; read?: (site: string) => Promise<string | null> }): Promise<Record<string, SiteVersions>>
