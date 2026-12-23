/**
 * The five places (docs/design/BUILD_PLAN.md phase 4, the Map board).
 *
 * Home · Find · Play · People · You. Every other page belongs to one of them
 * or to none (a title, a person, someone else's profile); the tab bar lights
 * the one you are inside, and lights nothing on a page that belongs to no tab
 * rather than guessing.
 *
 * Find keeps the `/app/search` address and the `search` key; only its name
 * changed. Up next is no longer a place: it folded into Home's "What you're
 * watching" (`/app/up-next` redirects there, next.config.mjs).
 */
export type TabKey =
  | "home"
  | "search"
  | "play"
  | "people"
  | "you";

export type Tab = { key: TabKey; label: string; href: string };

export function tabs(username: string | null): Tab[] {
  return [
    { key: "home", label: "Home", href: "/app" },
    { key: "search", label: "Find", href: "/app/search" },
    { key: "play", label: "Play", href: "/app/play" },
    { key: "people", label: "People", href: "/app/people" },
    { key: "you", label: "You", href: username ? `/app/profile/${username}` : "/app/welcome" },
  ];
}

const UNDER: [TabKey, RegExp][] = [
  // Up next and the old watchlist redirect to Home's queue; while that
  // navigation is pending, Home is the tab you're going to.
  ["home", /^\/app\/(up-next|watchlist)(\/|$)/],
  ["search", /^\/app\/(search|browse)(\/|$)/],
  ["play", /^\/app\/play(\/|$)/],
  // Messages, notifications, clubs and Tonight are moving into rooms; until
  // they have, they are still People's.
  ["people", /^\/app\/(people|messages|notification|clubs|tonight)(\/|$)/],
  ["you", /^\/app\/(profile\/setup|lists|import|data)(\/|$)/],
];

export function activeTab(pathname: string, username: string | null): TabKey | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/app") return "home";
  for (const [key, pattern] of UNDER) if (pattern.test(path)) return key;
  if (username) {
    const own = /^\/app\/profile\/([^/]+)/.exec(path)?.[1];
    if (own && safeDecode(own).toLowerCase() === username.toLowerCase()) return "you";
  }
  return null;
}

/**
 * Pages where the tab bar steps aside: inside a room the composer takes its
 * place (Back returns to People), onboarding has nowhere else to go yet, and
 * Decide and a take keep their one button where the bar would be.
 */
export function hidesTabBar(pathname: string): boolean {
  // A room (/app/people/<name>) hides it for its composer; Rooms, Activity and Blind four are pages of the tab.
  return /^\/app\/people\/(?!(rooms|find|activity)(\/|$))[^/]+/.test(pathname) || /^\/app\/(welcome|tonight|review)(\/|$)/.test(pathname);
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}
