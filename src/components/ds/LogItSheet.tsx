"use client";

import { useContext, useEffect, useRef, useState } from "react";
import useSWR, { mutate as mutateSWR } from "swr";
import toast from "react-hot-toast";
import { Check, ChevronRight, LoaderCircle, Search } from "lucide-react";
import Link from "@components/ui/AppLink";
import Sheet from "@components/ds/Sheet";
import DayChip from "@components/ds/DayChip";
import LogSheet from "@components/ds/LogSheet";
import { markToast } from "@components/ds/markToast";
import { useTitleSearch } from "@components/ds/TitlePicker";
import { EpisodeRow, episodesFetcher, type Episode } from "@components/ds/UpNextRows";
import type { PickedPerson } from "@components/ui/PersonPicker";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import UserPrefrenceContext, { type MediaStatus } from "@/app/contextAPI/userPrefrence";
import { fetchSaves } from "@/lib/db/upNext";
import { laneOf } from "@/lib/people/lanes";
import { fetchLikeliest, likeliestRows, type LikelyRow, type LikelyTitle, type TonightSave } from "@/lib/logging/likeliest";
import { deleteViewings, logMany, type ManyTitle } from "@/lib/logging/logMany";
import { dayWord, manyDone, manyLabel, yesterdayOf } from "@/lib/logging/logDetails";
import { todayIso } from "@/utils/viewings";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";

/**
 * Log it (board LogSearch), from the green button on phones and the bar on
 * desktop: search first, and before you type, what you're likeliest to have
 * just watched — tonight's pick, the next episode of a show you're on,
 * something part-way through, something passed to you (lib/logging/likeliest).
 *
 * One tap on a title opens its details (ds/LogSheet) with tonight, home and
 * whoever was there already filled in; Save puts it in the diary and prints
 * the stub. A next episode is one tap on its check, as on Up next.
 *
 * **Log many** is the same sheet with ticks: tick several, give them one day
 * (or none, for a back catalogue), and they go in together through
 * `/api/quick-add/bulk`, with Undo. It replaced the Quick add page.
 *
 * Nothing loads until the sheet opens: the body, the search index and the
 * reads mount only while it's open. The next episodes and your saves are Up
 * next's own reads on the same SWR keys, so a show ticked here has moved on
 * there too.
 */
export default function LogItSheet({ open, onClose, mode = "one" }: { open: boolean; onClose: () => void; mode?: "one" | "many" }) {
  return (
    <Sheet open={open} onClose={onClose} title="Log it">
      <Body onClose={onClose} initialMode={mode} />
    </Sheet>
  );
}

const key = (t: { itemType: string; itemId: string }) => `${t.itemType}:${t.itemId}`;

type DateChoice = "tonight" | "yesterday" | "pick" | "none";

function Body({ onClose, initialMode }: { onClose: () => void; initialMode: "one" | "many" }) {
  const { user, status } = useAuth();
  const me = status === "ok" ? user?.id ?? null : null;
  const region = (user?.watch_region || "US").toUpperCase();
  const { setStatus, refreshPreferences } = useContext(UserPrefrenceContext);
  const [query, setQuery] = useState("");
  const { q, results, asking } = useTitleSearch(query);
  const input = useRef<HTMLInputElement>(null);
  const [many, setMany] = useState(initialMode === "many");

  const { data: saves, error: savesError } = useSWR(me ? ["saves", me, region] : null, () => fetchSaves(me!, region), { revalidateOnFocus: false });
  const { data: episodes, error: episodesError, mutate: setEpisodes } = useSWR<{ items: Episode[] }>(me ? "/api/continue-watching" : null, episodesFetcher, {
    revalidateOnFocus: false,
  });
  const { data: likely, error: likelyError } = useSWR(me ? ["log-likeliest", me] : null, () => fetchLikeliest(me!), { revalidateOnFocus: false });

  // The sheet focuses its own panel once its children have mounted, so the
  // field takes focus back a moment later — typing is the point of this sheet.
  useEffect(() => {
    const t = setTimeout(() => input.current?.focus(), 30);
    return () => clearTimeout(t);
  }, []);

  const today = todayIso();
  const tonightSaves: TonightSave[] = (saves ?? [])
    .filter((s) => laneOf(s, today) === "tonight")
    .map((s) => ({
      itemId: s.itemId,
      itemType: s.itemType,
      itemName: s.itemName,
      imageUrl: s.imageUrl,
      with: s.withPerson ? { userId: s.withPerson.id, username: s.withPerson.username, avatarUrl: s.withPerson.avatarUrl } : null,
      withName: s.withName,
    }));
  const rows: LikelyRow<Episode>[] = likeliestRows({
    tonight: likely?.tonight ?? null,
    episodes: episodes?.items ?? [],
    partWay: likely?.partWay ?? [],
    passes: likely?.passes ?? [],
    tonightSaves,
  });
  const failed = !!me && ((!saves && !!savesError) || (!episodes && !!episodesError) || (!likely && !!likelyError));
  const loading = !!me && !failed && (!saves || !episodes || !likely);

  // ── One title: its details ───────────────────────────────────────────────
  const [picked, setPicked] = useState<{ title: LikelyTitle; people: PickedPerson[] } | null>(null);
  const openTitle = (title: LikelyTitle, row?: Extract<LikelyRow, { kind: "title" }>) =>
    setPicked({
      title,
      people: [
        ...(row?.with ?? []).map((p): PickedPerson => ({ kind: "user", userId: p.userId, username: p.username, avatarUrl: p.avatarUrl })),
        ...(row?.withName ? [{ kind: "name" as const, name: row.withName }] : []),
      ],
    });

  // ── Log many ─────────────────────────────────────────────────────────────
  const [ticked, setTicked] = useState<Map<string, ManyTitle>>(new Map());
  const [when, setWhen] = useState<DateChoice>("tonight");
  const [pickDay, setPickDay] = useState(yesterdayOf(today));
  const [sending, setSending] = useState(false);
  const toggle = (t: LikelyTitle) =>
    setTicked((cur) => {
      const next = new Map(cur);
      if (next.has(key(t))) next.delete(key(t));
      else next.set(key(t), { itemId: t.itemId, itemType: t.itemType, itemName: t.itemName, imageUrl: t.imageUrl });
      return next;
    });
  const day: string | null = when === "tonight" ? today : when === "yesterday" ? yesterdayOf(today) : when === "pick" ? pickDay : null;

  const sendMany = async () => {
    if (!me || sending || ticked.size === 0) return;
    const titles = [...ticked.values()];
    setSending(true);
    const { result, error } = await logMany(titles, day);
    setSending(false);
    if (error || !result) {
      toast.error(error ?? "That didn't save. Check your connection and try again.");
      return;
    }
    void refreshPreferences();
    void mutateSWR(["saves", me, region]);
    const undo = async () => {
      const removeError = await deleteViewings(me, result.viewings.map((v) => v.id));
      if (removeError) {
        toast.error(removeError);
        return;
      }
      // Each title back to exactly what it was.
      await Promise.all(
        titles.map((t) => {
          const was = (result.previous[key(t)] ?? null) as MediaStatus | null;
          if (was === "watched") return null;
          return setStatus({ itemId: t.itemId, status: was, mediaType: t.itemType, name: t.itemName, imgUrl: t.imageUrl ?? undefined, keepData: true });
        }),
      );
      await refreshPreferences();
      void mutateSWR(["saves", me, region]);
      toast.success(titles.length === 1 ? "Taken back out" : "All taken back out");
    };
    markToast({ text: manyDone(titles.length, day, todayIso()), hint: day ? undefined : "Marked as seen, without a date: they stay out of your diary.", undo: () => void undo() });
    onClose();
  };

  // What's ticked but not on screen (an earlier search) stays in view.
  const shownKeys = new Set([...(q ? results.map(key) : rows.filter((r) => r.kind !== "episode").map((r) => r.key))]);
  const offScreen = [...ticked.values()].filter((t) => !shownKeys.has(key(t)));

  const tickRow = (t: LikelyTitle, kicker: string | null, sub: string) => {
    const on = ticked.has(key(t));
    return (
      <li key={key(t)}>
        <button type="button" onClick={() => toggle(t)} aria-pressed={on} className="flex w-full items-center gap-3.5 rounded-control py-2 text-left transition-colors hover:bg-hover">
          <Poster url={t.imageUrl} />
          <RowText kicker={kicker} title={t.itemName} sub={sub} />
          <span aria-hidden className={`flex size-7 shrink-0 items-center justify-center rounded-md ${on ? "bg-action text-on-action" : "bg-raised ring-2 ring-inset ring-line-input"}`}>
            {on && <Check className="size-4" strokeWidth={3} />}
          </span>
        </button>
      </li>
    );
  };

  const openRow = (t: LikelyTitle, kicker: string | null, sub: string, onOpen: () => void) => (
    <li key={key(t)}>
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3.5 rounded-control py-2 text-left transition-colors hover:bg-hover">
        <Poster url={t.imageUrl} />
        <RowText kicker={kicker} title={t.itemName} sub={sub} />
        <ChevronRight className="size-4 shrink-0 text-ink-500" aria-hidden />
      </button>
    </li>
  );

  const label = "font-mono text-xs font-medium uppercase tracking-wider text-ink-500";
  const chip = (on: boolean) =>
    `inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors ${
      on ? "bg-inverse text-ink-900" : "bg-raised text-ink-0 ring-1 ring-inset ring-line-input hover:bg-hover"
    }`;

  return (
    <div className="grid gap-5">
      <label className="relative block">
        <span className="sr-only">Search films and series</span>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-500" aria-hidden />
        <input
          ref={input}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search films and series"
          autoComplete="off"
          className="h-12 w-full rounded-control bg-raised pl-10 pr-10 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        />
        {asking && <LoaderCircle className="absolute right-3.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-ink-500" aria-hidden />}
      </label>

      <div className="flex items-center justify-between gap-4 rounded-card bg-raised px-4 py-3 ring-1 ring-inset ring-line">
        <span className="min-w-0">
          <span id="log-many" className="block text-sm font-semibold text-ink-0">
            Log many
          </span>
          <span className="block text-xs text-ink-500">Tick several, give them one date</span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={many}
          aria-labelledby="log-many"
          onClick={() => setMany((m) => !m)}
          className="-mr-1 flex h-11 w-14 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <span aria-hidden className={`flex h-7 w-12 items-center rounded-full p-0.5 transition-colors ${many ? "justify-end bg-action" : "justify-start bg-active"}`}>
            <span className="size-6 rounded-full bg-raised shadow-sm" />
          </span>
        </button>
      </div>

      <section aria-labelledby="log-list" className="grid gap-1">
        <h3 id="log-list" className={label}>
          {q ? "Matches" : many ? "Tick everything you watched" : "Likeliest right now"}
        </h3>

        {many && offScreen.length > 0 && <ul className="divide-y divide-line">{offScreen.map((t) => tickRow(t, "Ticked", t.itemType === "tv" ? "Series" : "Film"))}</ul>}

        {q ? (
          <ul className="divide-y divide-line" aria-label="Matches">
            {results.map((t) => {
              const sub = [t.year, t.itemType === "tv" ? "Series" : "Film"].filter(Boolean).join(" · ");
              return many ? tickRow(t, null, sub) : openRow(t, null, sub, () => openTitle(t));
            })}
            {results.length === 0 && q.length >= 2 && <li className="py-3 text-sm text-ink-500">{asking ? "Looking…" : "Nothing by that name."}</li>}
          </ul>
        ) : failed ? (
          <p className="py-2 text-sm text-ink-500">What you&apos;re watching didn&apos;t load. Search for the title instead.</p>
        ) : loading ? (
          // The rows' own shape, in a tone that shows on the sheet (raised is the sheet's own colour).
          <div className="divide-y divide-line" aria-hidden>
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex min-h-16 items-center gap-3 py-2">
                <span className="aspect-2/3 w-10 shrink-0 rounded-media bg-hover" />
                <span className="flex flex-1 flex-col gap-2">
                  <span className="h-3 w-2/5 rounded-full bg-hover" />
                  <span className="h-3 w-3/5 rounded-full bg-hover" />
                </span>
              </div>
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="py-2 text-sm leading-relaxed text-ink-500">
            Search for anything you&apos;ve watched. Tonight&apos;s pick, your next episodes and what people pass you show up here first.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((r) => {
              if (r.kind === "episode") {
                // An episode is ticked on its own check, as on Up next; Log many is for whole titles.
                if (many) return null;
                return (
                  <EpisodeRow
                    key={r.key}
                    episode={r.episode}
                    all={episodes!.items}
                    onMarked={(next) => void setEpisodes(next, { revalidate: false })}
                    onFailed={() => void setEpisodes()}
                    onSaved={() => void setEpisodes()}
                  />
                );
              }
              if (many) return tickRow(r.title, r.kicker, r.sub);
              if (r.kind === "series") {
                return (
                  <li key={r.key}>
                    <Link href={titlePath("tv", r.title.itemId, r.title.itemName)} onClick={onClose} className="flex items-center gap-3.5 rounded-control py-2 transition-colors hover:bg-hover">
                      <Poster url={r.title.imageUrl} />
                      <RowText kicker={r.kicker} title={r.title.itemName} sub={r.sub} />
                      <ChevronRight className="size-4 shrink-0 text-ink-500" aria-hidden />
                    </Link>
                  </li>
                );
              }
              return openRow(r.title, r.kicker, r.sub, () => openTitle(r.title, r));
            })}
          </ul>
        )}
        {!many && !q && (
          <p className="pt-2 text-xs leading-relaxed text-ink-500">
            One tap opens the log with tonight, home and who was there already filled in. Watched it another day? Search, then change the date.
          </p>
        )}
      </section>

      {many && (
        <div className="sticky bottom-0 -mx-5 grid gap-3 border-t border-line bg-overlay px-5 pb-1 pt-3">
          <div role="group" aria-label="One date for all of them" className="flex flex-wrap gap-2">
            <button type="button" className={chip(when === "tonight")} aria-pressed={when === "tonight"} onClick={() => setWhen("tonight")}>
              Tonight
            </button>
            <button type="button" className={chip(when === "yesterday")} aria-pressed={when === "yesterday"} onClick={() => setWhen("yesterday")}>
              Yesterday
            </button>
            <DayChip
              value={pickDay}
              max={today}
              on={when === "pick"}
              className={chip(when === "pick")}
              onPick={(d) => {
                setPickDay(d);
                setWhen("pick");
              }}
            />
            <button type="button" className={chip(when === "none")} aria-pressed={when === "none"} onClick={() => setWhen("none")}>
              No date
            </button>
          </div>
          <p className="text-xs text-ink-500">
            {when === "none" ? "Seen at some point: marked watched, kept out of your diary." : `Each one goes in your diary on ${dayWord(day ?? today, today)}.`}{" "}
            <Link href="/app/import" onClick={onClose} className="font-medium text-accent underline decoration-line-input underline-offset-4">
              Bringing years of it from somewhere else?
            </Link>
          </p>
          <button type="button" onClick={() => void sendMany()} disabled={sending || ticked.size === 0} className="btn-primary h-12 w-full text-base disabled:bg-active disabled:text-ink-400">
            {sending && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
            {manyLabel(ticked.size, day, today)}
          </button>
        </div>
      )}

      {picked && me && (
        <LogSheet
          open
          onClose={() => setPicked(null)}
          userId={me}
          viewing={null}
          itemId={picked.title.itemId}
          itemType={picked.title.itemType}
          itemName={picked.title.itemName}
          imageUrl={picked.title.imageUrl}
          prefill={{ day: today, place: "home", people: picked.people }}
          back={{ label: "Back to Log it", onClick: () => setPicked(null) }}
          onChanged={() => void mutateSWR(["log-likeliest", me])}
          onFinished={onClose}
        />
      )}
    </div>
  );
}

function Poster({ url }: { url: string | null }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={getPosterUrl(url, "w92")} alt="" decoding="async" className="aspect-2/3 w-11 shrink-0 rounded-media bg-hover object-cover" />;
}

function RowText({ kicker, title, sub }: { kicker: string | null; title: string; sub: string }) {
  return (
    <span className="min-w-0 flex-1">
      {kicker && <span className="block truncate font-mono text-xs uppercase tracking-wider text-accent">{kicker}</span>}
      <span className="block truncate font-display text-base text-ink-0">{title}</span>
      {sub && <span className="block truncate text-xs text-ink-500">{sub}</span>}
    </span>
  );
}
