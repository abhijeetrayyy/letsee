"use client";

import { useState } from "react";
import useSWR from "swr";
import toast from "react-hot-toast";
import { Ban, Check, CheckCheck, ChevronRight, Clock, Heart, LoaderCircle, NotebookPen, Play } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import Sheet from "@components/ds/Sheet";
import { useMarks } from "@components/ds/MarkTiles";
import { markToast } from "@components/ds/markToast";
import { useDetails, type LogTitle } from "@components/ds/LogItButton";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { fetchMyViewings, fetchWatchCompanions } from "@/lib/db/viewings";
import { viewingsKey } from "@/lib/db/keys";
import { restorePass, sendThanks, setPassAside } from "@/lib/db/upNext";
import { fetchOpenPasses } from "@/lib/logging/likeliest";
import { fetchPlan, planColumns, planWhen, thanksText, writePlan, type PlanWhen } from "@/lib/logging/plan";
import type { MarkKey } from "@/lib/logging/marks";
import { todayIso } from "@/utils/viewings";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";

/**
 * Mark a title from wherever its poster is (board MarkSheet): **Watch later**
 * — with what it's saved for and who you'll watch it with — **Watching**,
 * **Watched…**, **Favourite**, and, when someone passed it to you, **Not for
 * me** and **Thank them**.
 *
 * Each mark is one tap with Undo (ds/MarkTiles `useMarks`, the rules in
 * lib/logging/marks). **Watched…** is the exception on purpose: it opens the
 * log (ds/LogSheet) dated tonight, because an undated mark never reaches the
 * diary, the stub book or Your 2026 — the quick one-tap Watched stays on the
 * title's own marks.
 *
 * Saved for and with are the save's own columns (migration 097), written
 * only while it's a save. The thanks is an ordinary message in your room with
 * whoever passed it, sent on Done, never on its own; Not for me sets their
 * pass aside, and they aren't told.
 */
export default function MarkSheet({ title, onClose }: { title: LogTitle; onClose: () => void }) {
  const { user } = useAuth();
  const me = user?.id ?? null;
  const today = todayIso();
  const item = { itemId: title.itemId, itemType: title.itemType };

  const { data: viewings, mutate: refreshViewings } = useSWR(me ? viewingsKey(title.itemId, title.itemType, me) : null, () => fetchMyViewings(me!, title.itemId, title.itemType), {
    revalidateOnFocus: false,
  });
  const { data: passes, mutate: refreshPass } = useSWR(me ? ["pass-for", me, title.itemType, title.itemId] : null, () => fetchOpenPasses(me!, { limit: 1, title: item }), {
    revalidateOnFocus: false,
  });
  const pass = passes?.[0] ?? null;
  const logged = (viewings?.length ?? 0) > 0;
  const details = useDetails(title, { onChanged: () => void refreshViewings() });
  const { marks, tap, busy, status } = useMarks(title, { logged, onLoggedTap: () => details.open(viewings?.[0] ?? null), where: "elsewhere" });
  const later = status === "watchlist";

  const { data: plan, mutate: refreshPlan } = useSWR(me && later ? ["save-plan", me, title.itemType, title.itemId] : null, () => fetchPlan(me!, item), { revalidateOnFocus: false });
  const { data: companions } = useSWR(me && later ? ["watches-with", me] : null, () => fetchWatchCompanions(me!, 8), { revalidateOnFocus: false });
  const when = planWhen(plan ?? null, today);
  const withPeople = [
    ...(companions ?? []).filter((c) => c.userId && c.username).map((c) => ({ id: c.userId!, username: c.username!, avatarUrl: c.avatarUrl })),
    ...(pass ? [{ id: pass.from.userId, username: pass.from.username, avatarUrl: pass.from.avatarUrl }] : []),
  ].filter((p, i, all) => all.findIndex((x) => x.id === p.id) === i).slice(0, 4);
  const withId = plan?.withUserId ?? null;
  const withName = withPeople.find((p) => p.id === withId)?.username ?? plan?.withName ?? null;

  const [thank, setThank] = useState(true);
  const [sending, setSending] = useState(false);

  const savePlan = async (columns: Parameters<typeof writePlan>[2]) => {
    if (!me) return;
    const error = await writePlan(me, item, columns);
    if (error) toast.error(error);
    await refreshPlan();
  };

  const notForMe = async () => {
    if (!me || !pass) return;
    const error = await setPassAside(me, pass.id);
    if (error) {
      toast.error(error);
      return;
    }
    await refreshPass();
    markToast({
      text: "Set aside",
      hint: `${pass.from.username} isn't told.`,
      undo: () => void restorePass(me, pass.id).then(() => refreshPass()),
    });
  };

  const done = async () => {
    if (me && pass && later && thank) {
      setSending(true);
      const error = await sendThanks(me, pass.from.userId, thanksText(title.itemName, when));
      setSending(false);
      if (error) {
        toast.error(error);
        return;
      }
      toast.success(`Thanks sent to ${pass.from.username}`);
    }
    onClose();
  };

  const mark = (k: MarkKey) => marks.find((m) => m.key === k);
  const poster = title.imageUrl ? getPosterUrl(title.imageUrl, "w185") : null;
  const label = "font-mono text-xs font-medium uppercase tracking-wider text-ink-500";
  const chip = (on: boolean) =>
    `inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors ${
      on ? "bg-inverse text-ink-900" : "bg-raised text-ink-0 ring-1 ring-inset ring-line-input hover:bg-hover"
    }`;

  const summary = later
    ? ["Watch later", when === "tonight" ? "tonight" : when === "weekend" ? "this weekend" : when === "someday" ? "someday" : null, withName ? `with ${withName}` : "just you", pass && thank ? "thanks on Done" : null]
        .filter(Boolean)
        .join(" · ")
    : status === "watching"
      ? "Watching · it waits on Home"
      : status === "watched"
        ? logged
          ? "In your diary"
          : "Marked watched · not in your diary yet"
        : "Not marked";

  return (
    <Sheet
      open
      onClose={onClose}
      title={title.itemName}
      description={pass ? `From ${pass.from.username}${pass.note?.trim() ? `: “${pass.note.trim()}”` : ""}` : title.itemType === "tv" ? "Where are you with this series?" : "Seen it, watching it, want to, or love it?"}
    >
      <div className="grid gap-4">
        <div className="flex items-center gap-3">
          {poster && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={poster} alt="" className="aspect-2/3 w-12 shrink-0 rounded-media object-cover ring-1 ring-inset ring-line-strong" />
          )}
          <Link href={titlePath(title.itemType, title.itemId, title.itemName)} onClick={onClose} className="min-w-0 text-sm font-medium text-accent underline decoration-line-input underline-offset-4 hover:text-accent-soft">
            Open {title.itemType === "tv" ? "the series" : "the film"}
          </Link>
        </div>

        <ul className="grid gap-1.5">
          <li className={`rounded-card ${later ? "bg-raised-2 ring-1 ring-inset ring-line" : ""}`}>
            <Row
              icon={Clock}
              title="Watch later"
              sub={mark("later")?.disabled ? `${mark("later")!.disabled}, so it's not for later` : "Stays on your list until you get to it"}
              on={later}
              busy={busy === "later"}
              onClick={() => void tap("later")}
            />
            {later && (
              <div className="grid gap-4 px-3.5 pb-4 pt-1">
                <div role="group" aria-labelledby="mark-for" className="grid gap-2">
                  <span id="mark-for" className={label}>
                    Save it for
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ["tonight", "Tonight"],
                        ["weekend", "This weekend"],
                        ["someday", "Someday"],
                      ] as [PlanWhen, string][]
                    ).map(([value, word]) => (
                      <button key={value} type="button" className={chip(when === value)} aria-pressed={when === value} onClick={() => void savePlan(planColumns(value, today))}>
                        {word}
                      </button>
                    ))}
                  </div>
                </div>
                <div role="group" aria-labelledby="mark-with" className="grid gap-2">
                  <span id="mark-with" className={label}>
                    With
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {withPeople.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`${chip(withId === p.id)} pl-1.5`}
                        aria-pressed={withId === p.id}
                        onClick={() => void savePlan(withId === p.id ? { save_with_user_id: null, save_with_name: null } : { save_with_user_id: p.id, save_with_name: null })}
                      >
                        <Avatar src={p.avatarUrl} name={p.username} size={26} />
                        {p.username}
                      </button>
                    ))}
                    <button
                      type="button"
                      className={chip(!withId && !plan?.withName)}
                      aria-pressed={!withId && !plan?.withName}
                      onClick={() => void savePlan({ save_with_user_id: null, save_with_name: null })}
                    >
                      Just me
                    </button>
                  </div>
                  <p className="text-xs text-ink-500">
                    {withName
                      ? pass && withId === pass.from.userId
                        ? `With ${pass.from.username}, who passed it to you.`
                        : `It comes up when you decide what to watch with ${withName}.`
                      : "Just you."}
                  </p>
                </div>
                {pass && (
                  <div className="flex items-center justify-between gap-4">
                    <span className="min-w-0">
                      <span id="mark-thank" className="block text-sm font-semibold text-ink-0">
                        Thank {pass.from.username}
                      </span>
                      <span className="block text-xs text-ink-500">
                        {thank ? `On Done, ${pass.from.username} sees “${thanksText(title.itemName, when)}” in your room.` : `Nothing is sent. You can thank ${pass.from.username} any time.`}
                      </span>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={thank}
                      aria-labelledby="mark-thank"
                      onClick={() => setThank((t) => !t)}
                      className="-mr-1 flex h-11 w-14 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                    >
                      <span aria-hidden className={`flex h-7 w-12 items-center rounded-full p-0.5 transition-colors ${thank ? "justify-end bg-action" : "justify-start bg-active"}`}>
                        <span className="size-6 rounded-full bg-raised shadow-sm" />
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </li>
          <li>
            <Row
              icon={Play}
              title={mark("watching")?.label ?? "Watching"}
              sub={title.itemType === "tv" ? "You've started it. Its next episode waits for you." : "You've started it. It waits on Home."}
              on={!!mark("watching")?.on}
              busy={busy === "watching"}
              onClick={() => void tap("watching")}
            />
          </li>
          {title.itemType === "tv" && (
            <li>
              <Row icon={CheckCheck} title="Finished" sub="Every aired episode marked, without a date" on={!!mark("finished")?.on} busy={busy === "finished"} onClick={() => void tap("finished")} />
            </li>
          )}
          <li>
            <Row
              icon={NotebookPen}
              title={logged ? "Watched again…" : "Watched…"}
              sub={logged ? "Another night, with its own stub" : "Pick the day, who with, stars and words"}
              on={false}
              chevron
              onClick={() => details.open(null, { again: logged, prefill: withId && withName ? { people: [{ kind: "user", userId: withId, username: withName, avatarUrl: withPeople.find((p) => p.id === withId)?.avatarUrl ?? null }] } : undefined })}
            />
          </li>
          <li>
            <Row icon={Heart} title="Favourite" sub="Sits with your favourites on your profile" on={!!mark("favourite")?.on} busy={busy === "favourite"} onClick={() => void tap("favourite")} />
          </li>
          {pass && (
            <li>
              <Row icon={Ban} title="Not for me" sub={`Set aside. ${pass.from.username} isn't told.`} on={false} onClick={() => void notForMe()} />
            </li>
          )}
        </ul>

        <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
          <span className="min-w-0 truncate text-xs text-ink-500" aria-live="polite">
            {summary}
          </span>
          <button type="button" onClick={() => void done()} disabled={sending} className="btn-primary h-11 shrink-0 px-6 text-sm disabled:opacity-60">
            {sending && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
            Done
          </button>
        </div>
      </div>
      {details.sheet}
    </Sheet>
  );
}

function Row({
  icon: Icon,
  title,
  sub,
  on,
  busy = false,
  chevron = false,
  onClick,
}: {
  icon: typeof Check;
  title: string;
  sub: string;
  on: boolean;
  busy?: boolean;
  chevron?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={chevron ? undefined : on}
      disabled={busy}
      className={`flex w-full items-center gap-3.5 rounded-card px-3.5 py-3 text-left transition-colors ${on ? "" : "hover:bg-hover"}`}
    >
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${on ? "bg-action text-on-action" : "bg-raised-2 text-ink-0 ring-1 ring-inset ring-line"}`}>
        {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Icon className={`size-4 ${on && (Icon === Heart || Icon === Play) ? "fill-current" : ""}`} aria-hidden />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium text-ink-0">{title}</span>
        <span className="block text-xs text-ink-500">{sub}</span>
      </span>
      {chevron ? (
        <ChevronRight className="size-4 shrink-0 text-ink-500" aria-hidden />
      ) : (
        on && <Check className="size-4 shrink-0 text-accent" aria-hidden />
      )}
    </button>
  );
}
