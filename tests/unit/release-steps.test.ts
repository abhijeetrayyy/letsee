import { describe, expect, it } from "vitest";
import { atHome, releaseSteps } from "@components/detail/releaseSteps";

/** How it came out: the steps along the line, from TMDB's release dates (Main board). */
const d = (iso: string, type: number, note = "") => ({ release_date: `${iso}T00:00:00.000Z`, type, ...(note ? { note } : {}) });

const DUNE = [
  { iso_3166_1: "MX", release_dates: [d("2024-02-06", 1, "Mexico City"), d("2024-02-29", 3)] },
  { iso_3166_1: "FR", release_dates: [d("2024-02-12", 1, "Le Grand Rex"), d("2024-02-28", 3), d("2024-10-04", 6, "Canal+")] },
  { iso_3166_1: "GB", release_dates: [d("2024-02-15", 1, "London, England"), d("2024-03-01", 3), d("2024-04-15", 4)] },
  { iso_3166_1: "US", release_dates: [d("2024-03-01", 3), d("2024-04-16", 4), d("2024-05-14", 5, "Blu-ray / DVD"), d("2024-05-21", 4, "HBO Max"), d("2026-11-13", 2, "IMAX re-release")] },
  { iso_3166_1: "IN", release_dates: [d("2024-03-01", 3)] },
  { iso_3166_1: "CN", release_dates: [d("2024-03-08", 3), d("2026-06-13", 1, "Shanghai International Film Festival")] },
];

describe("releaseSteps", () => {
  it("tells the story in order, six steps at most", () => {
    const steps = releaseSteps(DUNE, "US");
    expect(steps.map((s) => [s.date, s.label])).toEqual([
      ["2024-02-06", "World premiere"],
      ["2024-02-12", "Premieres"],
      ["2024-03-01", "In cinemas"],
      ["2024-04-16", "To watch at home"],
      ["2024-05-21", "Streaming"],
      ["2026-11-13", "Back in IMAX"],
    ]);
    expect(steps[1]).toMatchObject({ until: "2024-02-15", notes: ["Le Grand Rex", "London, England"] });
    expect(steps[2].where).toEqual(["US", "GB", "IN"]);
    expect(steps[4].notes).toEqual(["HBO Max"]);
  });

  it("opens on the reader's own day", () => {
    const cinemas = releaseSteps(DUNE, "FR").find((s) => s.key === "cinemas");
    expect(cinemas).toMatchObject({ date: "2024-02-28", where: ["FR"] });
  });

  it("falls to the day most countries share, and says nothing it has no date for", () => {
    const steps = releaseSteps(DUNE.map((c) => ({ ...c, release_dates: c.release_dates.filter((e) => e.type === 3) })), "SE");
    expect(steps.map((s) => [s.key, s.date])).toEqual([["cinemas", "2024-03-01"]]);
    expect(releaseSteps([], "US")).toEqual([]);
  });

  it("names the service in the table when TMDB does", () => {
    const row = (country: string) => ({ country, cinemas: null, rated: null, home: null });
    expect(atHome(DUNE, row("US"))).toEqual({ service: "HBO Max", date: "2024-05-21" });
    expect(atHome(DUNE, row("GB"))).toEqual({ service: null, date: "2024-04-15" });
    expect(atHome(DUNE, row("IN"))).toBeNull();
  });
});
