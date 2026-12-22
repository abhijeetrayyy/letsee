import { ChevronRight } from "lucide-react";
import Link from "@components/ui/AppLink";
import Faces from "@components/ds/Faces";
import type { ListCard } from "@/lib/db/lists";
import { listPath } from "@/utils/urls";
import PosterFan from "./PosterFan";

/**
 * A list as a card (boards Profile and ProfilePhone): its first posters, one
 * over the next, the name, how much is on it, and who made it. One row on a
 * phone. The same card on a profile and on the lists page.
 */
export default function ListTile({ list: l, keepers, by }: { list: ListCard; keepers: { username: string; avatarUrl: string | null }[]; by: string }) {
  return (
    <Link href={listPath(l.id, l.name)} className="flex h-full items-center gap-3.5 rounded-card border border-line bg-raised p-3 transition-colors hover:bg-hover sm:flex-col sm:items-stretch sm:p-4">
      <PosterFan posters={l.posters} />
      <span className="flex min-w-0 flex-1 flex-col gap-1 sm:gap-3.5">
        <span className="flex flex-col gap-0.5 sm:gap-1">
          <strong className="line-clamp-2 text-base font-semibold leading-snug text-ink-0 sm:text-lg">{l.name}</strong>
          <span className="text-sm text-ink-400">
            {l.count} {l.count === 1 ? "title" : "titles"}
          </span>
        </span>
        <span className="mt-auto flex min-w-0 items-center gap-2 text-xs text-ink-500 sm:text-sm">
          <Faces people={keepers} size={24} max={4} />
          <span className="truncate">{by}</span>
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-ink-500 sm:hidden" aria-hidden />
    </Link>
  );
}

/** Four across on a wide screen, one row each on a phone. */
export const listGrid = "grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4";
