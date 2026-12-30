// BL-88: the Public vs private page's filter, one per project ("only what is private in calendarkit"). It lives in the
// address (#/sites?show=calendarkit:private), so ← → step through it, and the last one shown is remembered in this browser.
export type SiteFilter = 'all' | 'private' | 'public' | 'different';
export const SITE_FILTERS: { key: SiteFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'private', label: 'Only private' },
  { key: 'public', label: 'Only public' },
  { key: 'different', label: 'Different' },
];
/** Repo → its filter; a repo that is not in it shows all. */
export type SiteShow = Record<string, SiteFilter>;

export const SITE_SHOW_KEY = 'backlogkit.sites-show';

export function parseShow(text: string | null): SiteShow | undefined {
  const pairs = (text ?? '').split(',').flatMap((s) => {
    const [repo, f] = s.split(':');
    return repo && f !== 'all' && SITE_FILTERS.some((x) => x.key === f) ? [[repo, f as SiteFilter] as const] : [];
  });
  return pairs.length ? Object.fromEntries(pairs) : undefined;
}

/** The address's words; '' when every project shows all. */
export const showText = (s: SiteShow | undefined) =>
  Object.entries(s ?? {})
    .filter(([, f]) => f !== 'all')
    .map(([repo, f]) => `${encodeURIComponent(repo)}:${f}`)
    .join(',');

export function loadShow(): SiteShow | undefined {
  try {
    return parseShow(localStorage.getItem(SITE_SHOW_KEY));
  } catch {
    return undefined;
  }
}

export function saveShow(s: SiteShow | undefined) {
  try {
    localStorage.setItem(SITE_SHOW_KEY, Object.entries(s ?? {}).map(([r, f]) => `${r}:${f}`).join(','));
  } catch {
    // storage blocked: the filter lasts as long as the address
  }
}
