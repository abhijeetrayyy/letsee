import { getPosterUrl } from "@/utils/imageUrl";

/**
 * A list's cover: its first four posters, one overlapping the next (boards
 * Profile and ProfilePhone). Three, small, on a phone. A list with nothing in
 * it yet is one quiet place, not four missing ones.
 */
export default function PosterFan({ posters }: { posters: (string | null)[] }) {
  const shown = posters.slice(0, 4);
  return (
    <span aria-hidden className="flex shrink-0 overflow-hidden max-sm:[&>img:nth-child(4)]:hidden">
      {shown.length === 0 && <span className="aspect-2/3 w-12 rounded-media border border-dashed border-line-strong sm:w-24" />}
      {shown.map((p, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={i}
          src={getPosterUrl(p, "w185")}
          alt=""
          loading="lazy"
          decoding="async"
          className={`aspect-2/3 w-12 shrink-0 rounded-media bg-hover object-cover shadow-lg ring-1 ring-raised sm:w-24 ${i ? "-ml-6.5 sm:-ml-11" : ""}`}
        />
      ))}
    </span>
  );
}
