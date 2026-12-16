// The pages the design scripts visit signed out, by name. Shared by
// design-screens.mjs (screenshots) and design-audit.mjs (the definition of
// done checks), so the two always look at the same set.
//
// Signed-in pages need the fixture mode in docs/design/EXECUTION.md §1, which
// is not built; signed out, the /app pages show their signed-out state.
export const SCREENS = [
  ["front-door", "/"],
  ["login", "/login"],
  ["signup", "/signup"],
  ["forgot-password", "/forgot-password"],
  ["invite", "/invite?from=ray"],
  ["home-signed-out", "/app"],
  ["film", "/app/movie/27205"],
  ["series", "/app/tv/1396"],
  ["episode", "/app/tv/1396/season/1/episode/1"],
  ["person", "/app/person/525"],
  ["search", "/app/search"],
  ["search-query", "/app/search?q=dune"],
  ["search-people", "/app/search?scope=people"],
  ["browse", "/app/search?browse=1&genre=18"],
  ["profile", "/app/profile/ray"],
  ["stubs", "/app/profile/ray/stubs"],
  ["year", "/app/profile/ray/year/2026"],
  ["review", "/app/review/49"],
  ["lists", "/app/lists"],
  ["play", "/app/play"],
  ["play-frame", "/app/play/frame"],
  ["people-find", "/app/people/find"],
  ["tonight", "/app/tonight"],
  ["settings", "/app/settings"],
  ["import", "/app/import"],
];
