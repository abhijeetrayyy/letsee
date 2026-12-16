"use client";

import toast from "react-hot-toast";
import Link from "@components/ui/AppLink";
import Faces from "@components/ds/Faces";
import type { Pass, RoomPerson } from "@/lib/db/rooms";
import { inviteUrl } from "@/lib/people/invite";
import { names, whenWatched, type WeekGroup } from "@/lib/people/home";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
/**
 * The pieces of Home (docs/design/PAGES.md §1). Each renders only with
 * something real behind it; the page decides which appear and in what order.
 */

const primary = "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-action px-5 text-sm font-semibold text-on-action transition-colors hover:bg-action-hover disabled:opacity-60";
const quiet = "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-page/40 px-5 text-sm font-medium text-ink-0 ring-1 ring-inset ring-line-input backdrop-blur transition-colors hover:bg-hover disabled:opacity-60";

export function SectionTitle({ children, more }: { children: React.ReactNode; more?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-4">
      <h2 className="text-2xl text-ink-0 sm:text-3xl">{children}</h2>
      {more}
    </div>
  );
}

/* ── The hero ───────────────────────────────────────────────────────────── */

/**
 * The top of Home: one film, full bleed, lit by its own poster blurred to
 * fill the screen (the film's light, SYSTEM.md §1.5) — the same image the
 * page already shows, so no extra request. Everything above the fold on Home
 * is about a film and a person, never a form.
 */
export function Hero({ poster, eyebrow, title, href, labelledBy, name, children }: { poster: string; eyebrow: React.ReactNode; title: React.ReactNode; href: string; labelledBy: string; /** The title in words, for the poster link's name. */ name: string; children?: React.ReactNode }) {
  return (
    <section aria-labelledby={labelledBy} data-theme="dark" className="relative isolate overflow-hidden bg-page">
      <div aria-hidden className="absolute inset-0 -z-10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={poster} alt="" decoding="async" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-70" style={{ filter: "blur(64px) saturate(1.6)" }} />
        <div className="absolute inset-0 bg-linear-to-b from-page/20 via-page/50 to-page" />
        <div className="absolute inset-0 bg-linear-to-r from-page/60 via-page/10 to-transparent" />
      </div>
      <div className="mx-auto flex max-w-app items-end gap-5 px-4 pb-10 pt-10 sm:gap-8 sm:px-6 sm:pb-16 sm:pt-16 lg:px-8">
        <Link href={href} aria-label={`Open ${name}`} className="shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={poster} alt="" className="img-fade aspect-2/3 w-28 rounded-media object-cover shadow-2xl ring-1 ring-inset ring-line-strong sm:w-44 lg:w-56" />
        </Link>
        <div className="min-w-0 pb-1">
          <p className="font-mono text-xs uppercase tracking-wider text-accent">{eyebrow}</p>
          <h2 id={labelledBy} className="mt-2 text-3xl leading-tight text-ink-0 sm:text-5xl lg:text-6xl">
            {title}
          </h2>
          {children}
        </div>
      </div>
    </section>
  );
}

/* ── Waiting on you ─────────────────────────────────────────────────────── */

export function PassRow({ pass }: { pass: Pass & { person: RoomPerson } }) {
  const href = titlePath(pass.itemType, pass.itemId, pass.itemName);
  return (
    <li className="flex items-center gap-3.5 px-4 py-3.5">
      <Link href={href} aria-label={`Open ${pass.itemName}`} className="shrink-0">
        <img src={getPosterUrl(pass.imageUrl, "w92")} alt="" loading="lazy" className="aspect-2/3 w-10 rounded-media bg-hover object-cover" />
      </Link>
      <p className="min-w-0 flex-1 text-sm text-ink-400">
        <Link href={`/app/people/${encodeURIComponent(pass.person.username)}`} className="font-semibold text-ink-0 hover:underline">
          {pass.person.username}
        </Link>{" "}
        passed you <em className="font-display text-base not-italic text-ink-0">{pass.itemName}</em>
        {pass.note && <span className="mt-0.5 block truncate font-display text-base italic text-ink-300">“{pass.note}”</span>}
      </p>
      <Link href={href} className="inline-flex h-9 shrink-0 items-center rounded-full px-3.5 text-sm font-medium text-ink-200 ring-1 ring-inset ring-line-input hover:bg-hover hover:text-ink-0">
        Open
      </Link>
    </li>
  );
}

/* ── This week ──────────────────────────────────────────────────────────── */

export function WeekList({ groups, people, end = "That’s everyone this week." }: { groups: WeekGroup[]; people: Map<string, RoomPerson>; end?: string | null }) {
  return (
    <>
      <ol className="grid gap-1">
        {groups.map((g) => {
          const who = g.userIds.map((id) => people.get(id)).filter((p): p is RoomPerson => !!p);
          if (!who.length) return null;
          return (
            <li key={`${g.itemType}:${g.itemId}`}>
              <Link href={titlePath(g.itemType, g.itemId, g.itemName)} className="-mx-2 flex items-center gap-3.5 rounded-card px-2 py-2 transition-colors hover:bg-raised">
                <img src={getPosterUrl(g.imageUrl, "w92")} alt="" loading="lazy" className="aspect-2/3 w-11 shrink-0 rounded-media bg-hover object-cover" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-ink-400">
                    <span className="font-medium text-ink-0">{names(who.map((p) => p.username))}</span> watched{" "}
                    <em className="font-display text-base not-italic text-ink-0">{g.itemName}</em>
                  </span>
                  <span className="mt-0.5 block font-mono text-xs uppercase tracking-wide text-ink-500">{whenWatched(g.latest)}</span>
                </span>
                <Faces people={who} />
              </Link>
            </li>
          );
        })}
      </ol>
      {end && <p className="mt-4 text-sm text-ink-500">{end}</p>}
    </>
  );
}

/* ── Inviting someone ───────────────────────────────────────────────────── */

/**
 * Invite by link: the system share sheet where there is one, the clipboard
 * otherwise. The link is your invited door (`/invite?from=you`), which opens
 * straight into your room once they join.
 */
export async function inviteSomeone(username: string | null | undefined) {
  const url = username ? inviteUrl(username) : `${window.location.origin}/signup`;
  const text = `I keep the films I watch on letsee${username ? ` (I'm ${username})` : ""}. Come and watch with me.`;
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title: "letsee", text, url });
      return;
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    toast.success("Invite copied. Paste it to them anywhere.");
  } catch {
    toast.error(`Couldn't copy. The link is ${url}`);
  }
}

export function NextStep({ title, body, action }: { title: string; body: string; action: React.ReactNode }) {
  return (
    <section aria-label="Next" className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card border border-line-strong px-4 py-4">
      <div className="min-w-0 flex-1 basis-56">
        <p className="text-base font-medium text-ink-0">{title}</p>
        <p className="mt-0.5 text-sm text-ink-500">{body}</p>
      </div>
      {action}
    </section>
  );
}

export const buttonClass = { primary, quiet };
