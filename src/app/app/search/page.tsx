import SearchV2 from "@components/search/v2/SearchV2";

/**
 * Find (BUILD_PLAN.md phase 4): the Search tab, renamed, at the same address —
 * titles, people and lists, the query in the URL, and browsing before you
 * type. `/app/search/[query]`, `/app/profile` and `/app/person` redirect here
 * (next.config.mjs).
 */
export default function SearchPage() {
  return <SearchV2 />;
}
