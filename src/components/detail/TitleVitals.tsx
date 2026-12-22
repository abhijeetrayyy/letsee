import TitleFacts, { type Fact } from "./TitleFacts";

/**
 * A film's facts, beside its release table (Main board): the ones the page
 * hasn't said yet. The genres are in the hero and the keywords are the threads
 * under The short of it, so neither is repeated here; how long it is and what
 * it cost and took are there too. This used to be a box of all of them, two
 * fifths of a narrow grid wide, that stretched the table beside it far past
 * its last row.
 */
const SAID_ABOVE = new Set(["runtime", "budget", "revenue"]);

export default function TitleVitals({
  facts,
  mediaType,
}: {
  facts: Fact[];
  mediaType: "movie" | "tv";
  /** Accepted from the title pages; both are already higher on the page. */
  genres?: { id: number; name: string }[];
  keywords?: { id: number; name: string }[];
}) {
  const left = mediaType === "movie" ? facts.filter((f) => !SAID_ABOVE.has(f.key)) : facts;
  if (left.length === 0) return null;
  return (
    <>
      <h3 className="sr-only">About this {mediaType === "tv" ? "series" : "film"}</h3>
      <TitleFacts facts={left} />
    </>
  );
}
