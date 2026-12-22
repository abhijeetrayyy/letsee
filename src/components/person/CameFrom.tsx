"use client";

import { useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "@components/ui/AppLink";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { filmKey, type PersonFilm } from "./youAndThem";

/**
 * "You came from Dune: Part Two, where he's Stilgar" (boards Person and
 * PersonPhone): shown when the page before this one was a title of theirs.
 *
 * The browser's own history says so (the Navigation API, or the referrer on
 * a fresh load), so nothing is tracked, stored or put in the address. Where a
 * browser has neither, the line isn't there. Read after mount: the page's
 * HTML is cached for everyone.
 */
type Entry = { url: string | null; index: number };
type NavigationLike = EventTarget & { currentEntry: Entry | null; entries: () => Entry[] };

const nav = () => (window as unknown as { navigation?: NavigationLike }).navigation;

/** "movie:693134" when the previous page was a title, else "". */
function previousTitle(): string {
  const n = nav();
  const at = n?.currentEntry?.index ?? 0;
  const before = (n && at > 0 ? n.entries()[at - 1]?.url : null) ?? document.referrer;
  if (!before) return "";
  try {
    const u = new URL(before);
    if (u.origin !== window.location.origin) return "";
    const m = /^\/app\/(movie|tv)\/(\d+)/.exec(u.pathname);
    return m ? `${m[1]}:${m[2]}` : "";
  } catch {
    return "";
  }
}

function subscribe(onChange: () => void): () => void {
  const n = nav();
  n?.addEventListener("currententrychange", onChange);
  return () => n?.removeEventListener("currententrychange", onChange);
}

function where(f: PersonFilm, hes: string, he: string): string | null {
  if (f.characters?.length) return `where ${hes} ${f.characters[0]}`;
  if (f.jobs?.includes("Director")) return `which ${he} directed`;
  return null;
}

export default function CameFrom({ films, hes, he, as }: { films: PersonFilm[]; hes: string; he: string; /** The pill over the name on a wide screen, or the card under the words on a phone. */ as: "pill" | "card" }) {
  const key = useSyncExternalStore(subscribe, previousTitle, () => "");
  const film = key ? films.find((f) => filmKey(f) === key) : undefined;
  if (!film) return null;
  const href = titlePath(film.mediaType, film.id, film.title);
  const role = where(film, hes, he);
  if (as === "pill") {
    return (
      <Link href={href} className="inline-flex h-9 max-w-full items-center gap-2 self-start rounded-full bg-raised/80 pl-2.5 pr-3.5 text-sm text-ink-400 ring-1 ring-inset ring-line-strong transition-colors hover:text-ink-0 max-sm:hidden">
        <ChevronLeft className="size-4 shrink-0" aria-hidden />
        <span className="truncate">
          Back to {film.title}
          {role ? `, ${role}` : ""}
        </span>
      </Link>
    );
  }
  return (
    <Link href={href} className="col-span-2 flex items-center gap-3 rounded-card bg-raised py-2 pl-2 pr-3 ring-1 ring-inset ring-line-strong sm:hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={getPosterUrl(film.posterPath, "w92")} alt="" decoding="async" className="aspect-2/3 w-8 shrink-0 rounded-sm bg-hover object-cover" />
      <span className="min-w-0 flex-1 text-sm leading-snug text-ink-500">
        You came from <span className="text-ink-0">{film.title}</span>
        {role && <span className="block truncate">{role}</span>}
      </span>
      <ChevronRight className="size-4 shrink-0 text-ink-500" aria-hidden />
    </Link>
  );
}
