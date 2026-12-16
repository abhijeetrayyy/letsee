const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";

export const NO_POSTER = "/no-photo.svg";
export const DEFAULT_AVATAR = "/avatar.svg";

function isAbsoluteUrl(value: string): boolean {
  return value.startsWith("http://") || value.startsWith("https://");
}

/** Resolve a TMDB poster/still path (or already-absolute URL) to a displayable image URL. */
export function getPosterUrl(
  path: string | null | undefined,
  size: "w92" | "w154" | "w185" | "w342" | "w500" = "w185",
): string {
  if (!path?.trim()) return NO_POSTER;
  const value = path.trim();
  if (isAbsoluteUrl(value)) return value;
  const clean = value.startsWith("/") ? value.slice(1) : value;
  return `${TMDB_IMAGE_BASE}/${size}/${clean}`;
}

/** Resolve a user avatar URL, falling back to the shared default avatar. */
export function getAvatarUrl(url: string | null | undefined): string {
  if (!url?.trim()) return DEFAULT_AVATAR;
  return url.trim();
}

/**
 * The URL for an `<img crossOrigin="anonymous">` — a share image drawn to a
 * canvas and exported.
 *
 * TMDB's image CDN sends `Access-Control-Allow-Origin` only to requests that
 * carry an Origin header, and does not `Vary` on it. So a poster the page has
 * already shown as a plain `<img>` sits in the browser cache without the
 * header, and the cross-origin copy of the same URL then fails: a CORS error, a
 * blank poster on the card, a failed export. A query string gives the
 * cross-origin copy a cache entry of its own; the CDN ignores it.
 */
export function corsImageUrl(url: string): string {
  if (!url.startsWith(`${TMDB_IMAGE_BASE}/`)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}cors`;
}
