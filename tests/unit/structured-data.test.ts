import { describe, expect, it } from "vitest";
import { tvEpisodeLd } from "@/utils/structuredData";
import { parseRouteId } from "@/utils/urls";

/**
 * The failure these guard against is a JSON-LD graph that describes real things
 * with URLs that 404. That is strictly worse than emitting nothing: a crawler
 * trusts the node, follows the link, and finds a dead page.
 *
 * So every url asserted here is checked two ways — that it is absolute, and
 * that the id embedded in the slug survives a round trip through parseRouteId,
 * which is the same function the route handlers use to resolve it.
 */

const path = (url: string) => new URL(url).pathname;
const idFromSegment = (segment: string) => parseRouteId(segment);

describe("tvEpisodeLd", () => {
  const ld = tvEpisodeLd({
    showId: 1396,
    showName: "Breaking Bad",
    seasonNumber: 5,
    episodeNumber: 14,
    name: "Ozymandias",
    overview: "Everything comes apart.",
    stillPath: "/still.jpg",
    airDate: "2013-09-15",
    runtime: 48,
  }) as any;

  it("nests inside both its season and its series", () => {
    expect(ld["@type"]).toBe("TVEpisode");
    expect(ld.episodeNumber).toBe(14);
    expect(ld.partOfSeason.seasonNumber).toBe(5);
    expect(ld.partOfSeries.name).toBe("Breaking Bad");
  });

  it("expresses runtime as an ISO 8601 duration, not a bare number", () => {
    // schema.org timeRequired is a Duration; "48" is silently ignored.
    expect(ld.timeRequired).toBe("PT48M");
  });

  it("links its season to where the season lives, not to a redirect", () => {
    // The season page became a tab of the series page (BUILD_PLAN.md phase 1);
    // /app/tv/:id/season/:n only redirects there with ?season=n
    // (next.config.mjs), so the graph names the destination itself.
    const url = new URL(ld.partOfSeason.url);
    const segments = url.pathname.split("/").filter(Boolean);
    expect(segments).toEqual(["app", "tv", "1396-breaking-bad"]);
    expect(url.searchParams.get("season")).toBe("5");
    expect(idFromSegment(segments[2])).toBe("1396");
  });

  it("keeps the id readable through the episode slug", () => {
    const segments = path(ld.url).split("/").filter(Boolean);
    expect(segments).toEqual([
      "app", "tv", "1396-breaking-bad", "season", "5", "episode", "14",
    ]);
    expect(idFromSegment(segments[2])).toBe("1396");
  });
});
