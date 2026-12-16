import Link from "@components/ui/AppLink";
import { Tag } from "lucide-react";
import { buildBrowseUrl } from "@/utils/browseUrl";

/**
 * Keywords, as doors rather than decoration.
 *
 * These were already on the page — as inert `<span>`s, sitting in the same
 * sidebar as genre chips that have been links all along. That inconsistency is
 * the whole of D2 in miniature: the data was fetched, rendered, and then led
 * nowhere.
 *
 * `mediaType` is not cosmetic. A keyword followed from a series has to search
 * TV, and the reason the existing keyword search couldn't be reused is that it
 * hardcodes `discover/movie` — so a keyword on *Severance* could only ever
 * return films.
 *
 * Owns its whole card, because the markup was byte-identical in the movie and
 * TV clients and duplicating it a third time is how the two pages drift.
 */
export default function KeywordChips({
  keywords = [],
  mediaType,
  limit = 15,
  /** Drop the card chrome — the hero rail supplies one panel for all three blocks. */
  bare = false,
}: {
  keywords?: { id: number; name: string }[];
  mediaType: "movie" | "tv";
  limit?: number;
  bare?: boolean;
}) {
  if (keywords.length === 0) return null;

  return (
    <div className={bare ? "" : "rounded-card bg-raised p-4 ring-1 ring-inset ring-line"}>
      <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-400">
        <Tag className="size-3.5" /> Keywords
      </h3>
      <div className="flex flex-wrap gap-2">
        {keywords.slice(0, limit).map((k) => (
          <Link
            key={k.id}
            href={buildBrowseUrl({ type: mediaType, keyword: String(k.id) })}
            // The genre chips' pill, as a quiet fill rather than an outline:
            // the finer taxonomy sits back.
            className="inline-flex min-h-9 items-center rounded-full bg-hover px-3.5 text-sm text-ink-400 transition-colors hover:bg-active hover:text-ink-0"
          >
            {k.name}
          </Link>
        ))}
      </div>
    </div>
  );
}
