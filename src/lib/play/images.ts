/**
 * TMDB art for the games, at the size it is shown and never above w1280
 * (docs/design/EXECUTION.md §4). Plain URLs to TMDB's own CDN: no image
 * optimisation in between.
 */
const TMDB = "https://image.tmdb.org/t/p";

export const stillUrl = (path: string) => `${TMDB}/w1280${path}`;
export const posterUrl = (path: string | null | undefined, size: "w92" | "w154" | "w185" | "w342" = "w185") => (path ? `${TMDB}/${size}${path}` : null);
export const faceUrl = (path: string | null | undefined, size: "w185" | "h632" = "w185") => (path ? `${TMDB}/${size}${path}` : null);
