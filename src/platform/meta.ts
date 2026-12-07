/**
 * Shared Open Graph fields. A route that sets its own `openGraph` replaces the parent's object
 * instead of merging, so spread this in to keep the site name and locale.
 */
export const OG_BASE = { siteName: 'CLC · Cái Lồng Câu', locale: 'vi_VN' } as const;
