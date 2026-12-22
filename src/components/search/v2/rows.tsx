"use client";

import Link from "@components/ui/AppLink";
import { getPosterUrl } from "@/utils/imageUrl";
import { listPath } from "@/utils/urls";

/** The small mono heading over each group of results (Find board). */
export function Label({ children, flush = false }: { children: React.ReactNode; flush?: boolean }) {
  return <h2 className={`font-mono text-xs font-normal uppercase tracking-wider text-ink-500 ${flush ? "" : "mb-2"}`}>{children}</h2>;
}

/** Three posters laid over each other, the first on top: a list at a glance. */
export function PosterStack({ posters }: { posters: (string | null)[] }) {
  return (
    <span aria-hidden className="relative block h-16.5 w-18.5 shrink-0">
      {posters
        .slice(0, 3)
        .map((p, i) => ({ p, i }))
        .reverse()
        .map(({ p, i }) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={getPosterUrl(p, "w92")} alt="" loading="lazy" className="absolute h-16 w-10.5 rounded-sm bg-hover object-cover shadow-md" style={{ left: `${i * 21.6}%`, top: `${(i === 0 ? 3 : i === 1 ? 2 : 0) * 1.5}%` }} />
        ))}
    </span>
  );
}

export function ListRow({ id, name, line, posters }: { id: number; name: string; line: React.ReactNode; posters?: (string | null)[] }) {
  return (
    <li>
      <Link
        data-result
        href={listPath(id, name)}
        className="-mx-2.5 flex min-h-11 items-center gap-3.5 rounded-control p-2.5 transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        {posters && posters.length > 0 && <PosterStack posters={posters} />}
        <span className="min-w-0">
          <strong className="line-clamp-2 font-semibold leading-snug text-ink-0">{name}</strong>
          <span className="line-clamp-2 text-sm text-ink-400">{line}</span>
        </span>
      </Link>
    </li>
  );
}
