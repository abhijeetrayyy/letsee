"use client";

import { useContext, useState } from "react";
import dynamic from "next/dynamic";
import useSWR from "swr";
import { ArrowRight, ChevronDown, ChevronRight, Pencil, Send } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import { useDetails } from "@components/ds/LogItButton";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import UserPrefrenceContext, { type MediaStatus } from "@/app/contextAPI/userPrefrence";
import type { Pass, RoomPerson } from "@/lib/db/rooms";
import { runtimeLabel } from "@/lib/rooms/events";
import { listsWithTitles } from "@/lib/search/find";
import { swrFetcher } from "@/utils/swrFetcher";
import { getPosterUrl } from "@/utils/imageUrl";
import { personPath, titlePath } from "@/utils/urls";
import type { PersonWorkResponse } from "@/app/api/person-work/route";
import { inRegion, stillUrl, useRegion, useTitleBrief } from "./browseData";
import MarkRow from "./MarkRow";
import { ListRow, Label } from "./rows";
import { PosterGrid } from "./PersonResult";
import type { Title } from "./useTitleSearch";

const PassSheet = dynamic(() => import("@components/ds/PassSheet"), { ssr: false });
const MarkSheet = dynamic(() => import("@components/ds/MarkSheet"), { ssr: false });

const STANDING: Record<MediaStatus, string> = {
  watchlist: "On your Watch later.",
  watched: "You've seen it.",
  watching: "You're part-way through it.",
  on_hold: "On hold for you.",
  dropped: "You stopped watching it.",
};

const pill = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full text-sm transition-colors";

/**
 * The first title for a query, large (FindPhone board, "Top match"): its
 * still, its poster and what it is, a line someone passed it to you with, the
 * four marks, and Log it and Pass — so the usual search ends here, without
 * opening the page. The still and the facts are one edge-cached request
 * (`/api/title-brief`); the picture itself is already in the search results,
 * so it doesn't wait for them.
 */
export default function TopMatch({ title, pass }: { title: Title; pass: (Pass & { person: RoomPerson }) | null }) {
  const { user, status: auth } = useAuth();
  const me = auth === "ok" ? user?.id ?? null : null;
  const { getStatus } = useContext(UserPrefrenceContext);
  const [sheet, setSheet] = useState<"pass" | "marks" | null>(null);
  const region = useRegion();
  const brief = useTitleBrief(title);
  const target = { itemId: title.itemId, itemType: title.itemType, itemName: title.itemName, imageUrl: title.imageUrl };
  const details = useDetails(target);
  const href = titlePath(title.itemType, title.itemId, title.itemName);
  const backdrop = title.backdrop ?? brief?.backdrop ?? null;
  const tv = title.itemType === "tv";
  const status = getStatus(title.itemId, title.itemType);
  const genres = brief?.genres.length ? brief.genres.map((g, i) => (i ? g.toLowerCase() : g)).join(", ") : title.meta?.genre;
  const facts = [title.year ?? brief?.year, tv ? (brief?.episodes ? `${brief.episodes} episodes` : "Series") : runtimeLabel(brief?.runtime ?? null), genres, title.meta?.rating ? `★ ${title.meta.rating.toFixed(1)} on TMDB` : null];

  return (
    <article aria-labelledby="top-match" className="overflow-hidden rounded-card border border-line bg-raised max-md:w-full md:border-2 md:border-ink-0">
      <Link href={href} tabIndex={-1} aria-hidden data-theme="dark" className="relative block h-37.5 overflow-hidden bg-page md:aspect-3/1 md:h-auto md:max-h-84 md:w-full">
        {backdrop && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={stillUrl(backdrop)} srcSet={`${stillUrl(backdrop)} 780w, ${stillUrl(backdrop, "w1280")} 1280w`} sizes="(min-width: 48rem) 57rem, 100vw" alt="" decoding="async" className="img-fade absolute inset-0 h-full w-full object-cover object-[50%_35%]" />
        )}
        <span className="absolute inset-0 bg-linear-to-t from-page/55 to-transparent to-60%" />
        <span className="absolute left-3 top-3 rounded-full bg-page/80 px-2.5 py-1 font-mono text-xs uppercase tracking-wide text-ink-0">Top match · {tv ? "Series" : "Film"}</span>
      </Link>

      <div className="flex flex-col gap-3.5 px-4 pb-4 md:px-5 md:pb-5">
        <div className="flex items-end gap-3.5 md:gap-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={getPosterUrl(title.imageUrl, "w342")} alt="" className="relative -mt-14 aspect-2/3 w-21 shrink-0 rounded-media border-3 border-raised bg-hover object-cover shadow-lg md:-mt-16 md:w-26" />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-3">
            <h2 id="top-match" className="text-3xl leading-tight text-ink-0">
              <Link data-result href={href} className="underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                {title.itemName}
              </Link>
            </h2>
            <p className="text-sm text-ink-400">{facts.filter(Boolean).join(" · ")}</p>
          </div>
          <span aria-hidden className="hidden shrink-0 items-center gap-2 self-center font-mono text-xs uppercase tracking-wide text-ink-500 md:flex">
            Enter
            <ArrowRight className="size-5 text-ink-0" />
          </span>
        </div>

        {(brief?.by.length || title.meta?.blurb) && (
          <p className="text-sm text-ink-300 md:text-base">
            {brief?.by.length ? (
              <>
                {tv ? "Created by " : "Directed by "}
                {brief.by.map((p, i) => (
                  <span key={p.id}>
                    {i > 0 && " and "}
                    <Link href={personPath(p.id, p.name)} className="font-medium text-accent hover:underline hover:underline-offset-4">
                      {p.name}
                    </Link>
                  </span>
                ))}
                .{" "}
              </>
            ) : null}
            {title.meta?.blurb}
          </p>
        )}

        {pass && (
          <Link href={`/app/people/${encodeURIComponent(pass.person.username)}`} className="flex items-center gap-3 rounded-card border border-line bg-page p-3 transition-colors hover:bg-hover">
            <Avatar src={pass.person.avatarUrl} name={pass.person.username} size={36} />
            <span className="flex min-w-0 flex-1 flex-col">
              <strong className="text-sm font-semibold text-ink-0">{pass.person.username} passed this to you</strong>
              {pass.note && <span className="line-clamp-2 font-display text-base leading-snug text-ink-300">“{pass.note}”</span>}
            </span>
            <ChevronRight className="size-4.5 shrink-0 text-ink-500" aria-hidden />
          </Link>
        )}

        <div className="flex flex-col gap-3.5 md:flex-row md:items-start md:gap-5">
          <div className="flex min-w-0 flex-col gap-2 md:max-w-read md:flex-1">
            <MarkRow title={target} />
            {status && <p className="text-sm text-ink-400">{STANDING[status]}</p>}
          </div>
          {me && (
            <div className="flex gap-2 md:h-15 md:items-center">
              <button type="button" onClick={() => details.open()} className={`${pill} bg-inverse px-5 font-semibold text-ink-900 hover:bg-inverse-2 max-md:flex-1`}>
                <Pencil className="size-4" aria-hidden />
                Log it
              </button>
              <button type="button" onClick={() => setSheet("pass")} className={`${pill} px-5 font-medium text-ink-0 ring-1 ring-inset ring-line-input hover:bg-hover max-md:flex-1`}>
                <Send className="size-4" aria-hidden />
                Pass
              </button>
              <button type="button" onClick={() => setSheet("marks")} aria-label={`All marks for ${title.itemName}`} aria-haspopup="dialog" className={`${pill} w-11 shrink-0 text-ink-0 ring-1 ring-inset ring-line-input hover:bg-hover`}>
                <ChevronDown className="size-4.5" aria-hidden />
              </button>
            </div>
          )}
        </div>

        {brief?.service && (
          <p className="border-t border-line pt-2.5 text-sm text-ink-500">
            Streaming on {brief.service} in {inRegion(region)} · availability from JustWatch
          </p>
        )}
      </div>
      {details.sheet}
      {me && sheet === "pass" && <PassSheet open onClose={() => setSheet(null)} me={me} title={target} />}
      {me && sheet === "marks" && <MarkSheet title={target} onClose={() => setSheet(null)} />}
    </article>
  );
}

/** "Your people and Past Lives": who of yours has seen it. */
export function PeopleOnIt({ title, who }: { title: Title; who: RoomPerson[] }) {
  if (!who.length) return null;
  return (
    <section aria-label={`Your people and ${title.itemName}`}>
      <Label>Your people and {title.itemName}</Label>
      <ul className="flex flex-col">
        {who.slice(0, 4).map((p) => (
          <li key={p.id}>
            <Link href={`/app/people/${encodeURIComponent(p.username)}`} className="-mx-2.5 flex min-h-11 items-center gap-3 rounded-control px-2.5 py-1.5 text-sm text-ink-400 transition-colors hover:bg-hover">
              <Avatar src={p.avatarUrl} name={p.username} size={36} />
              <span className="min-w-0">
                <strong className="font-semibold text-ink-0">{p.username}</strong> {title.itemType === "tv" ? "has seen it or is watching it" : "has seen it"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Lists it's on": lists you may see that have it (lib/search/find). */
export function ListsOn({ title }: { title: Title }) {
  const { data: lists } = useSWR(["lists-on", title.itemType, title.itemId], () => listsWithTitles([{ id: Number(title.itemId), type: title.itemType, title: title.itemName }], 3), { revalidateOnFocus: false });
  if (!lists?.length) return null;
  return (
    <section aria-label="Lists it's on">
      <Label>Lists it&apos;s on</Label>
      <ul className="flex flex-col">
        {lists.map((l) => (
          <ListRow key={l.id} id={l.id} name={l.name} posters={l.posters} line={l.owner ?? "On letsee"} />
        ))}
      </ul>
    </section>
  );
}

/** "More from Celine Song": what else the director made, the best known first. */
export function MoreFrom({ title }: { title: Title }) {
  const brief = useTitleBrief(title);
  const maker = brief?.by[0] ?? null;
  const { data: work } = useSWR<PersonWorkResponse>(maker ? `/api/person-work?id=${maker.id}` : null, swrFetcher, { revalidateOnFocus: false });
  const others = [...(work?.directed ?? []), ...(work?.created ?? [])]
    .filter((w) => !(String(w.id) === title.itemId && w.type === title.itemType) && w.posterPath && !w.upcoming && (w.votes ?? 0) >= 20)
    .sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0))
    .slice(0, 7);
  if (!maker || !others.length) return null;
  return (
    <section aria-label={`More from ${maker.name}`} className="max-md:order-2 max-md:w-full">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <Label flush>More from {maker.name}</Label>
        <Link href={personPath(maker.id, maker.name)} className="shrink-0 text-sm font-medium text-accent hover:underline hover:underline-offset-4">
          All on their page
        </Link>
      </div>
      <PosterGrid films={others.map((w) => ({ ...w, mark: null }))} />
    </section>
  );
}
