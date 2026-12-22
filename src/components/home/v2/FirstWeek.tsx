"use client";

import { Send } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import type { RoomPerson } from "@/lib/db/rooms";
import { card, inviteSomeone, outlinePill } from "./parts";

/**
 * Home before there are people on it (States board, "A brand-new person, no
 * people yet"): a few cards, numbered, each one thing to do — invite someone,
 * find someone already here and, until there is a diary, bring your history
 * or tap through a few films. It stays, without the welcome, until you have
 * three people; the names you've written on viewings are offered an invite.
 */
export default function FirstWeek({
  username,
  named,
  people,
  welcome,
  diaryEmpty,
}: {
  username: string | null;
  named: { name: string; viewings: number }[];
  people: RoomPerson[];
  /** Nothing here at all yet: greet them, rather than ask a question. */
  welcome: boolean;
  diaryEmpty: boolean;
}) {
  return (
    <section aria-labelledby="first-people">
      <h2 id="first-people" className={`text-ink-0 ${welcome ? "text-3xl md:text-4xl" : "text-2xl md:text-3xl"}`}>
        {welcome ? `Welcome in${username ? `, ${username}` : ""}.` : "Who do you watch with?"}
      </h2>
      <p className={`mb-4 mt-1 max-w-read text-ink-400 md:mb-5 ${welcome ? "text-base" : "text-sm"}`}>
        {welcome
          ? "Home fills up with the people you watch with: what they're on, what they pass you, nights you plan together. Start with one person."
          : people.length
            ? "Home fills up with what your people watch and pass you. One or two more and it comes alive."
            : "letsee is for the films you watch and the people you watch them with. Start with one person."}
      </p>

      {people.length > 0 && (
        <ul className="mb-4 flex flex-wrap gap-2">
          {people.map((p) => (
            <li key={p.id}>
              <Link href={`/app/people/${encodeURIComponent(p.username)}`} className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-raised pl-1.5 pr-4 text-sm font-medium text-ink-0 transition-colors hover:bg-hover">
                <Avatar src={p.avatarUrl} name={p.username} size={32} />
                {p.username}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <ol className="grid gap-3 md:gap-4 lg:grid-cols-2">
        <Step n={1} title="Invite someone you watch with" body="Send a link. When they join, you share a room.">
          <button type="button" onClick={() => void inviteSomeone(username)} className="btn-primary min-h-11 px-4.5 text-sm">
            <Send className="size-4" aria-hidden />
            Send an invite
          </button>
        </Step>
        <Step n={2} title="Find a friend by username" body="Look someone up who's already here, or see who the people you follow know.">
          <Link href="/app/people/find" className={outlinePill}>
            Find people
          </Link>
        </Step>
        {diaryEmpty && (
          <>
            <Step n={3} title="Bring your history" body="From Letterboxd, Trakt, TV Time, IMDb or Netflix, with its dates. Your past, in a few minutes.">
              <Link href="/app/import" className={outlinePill}>
                Import history
              </Link>
            </Step>
            <Step n={4} title="Mark a few you've seen" body="Tap through popular films. They'll be there when your people arrive.">
              <Link href="/app?log=many" className={outlinePill}>
                Mark films fast
              </Link>
            </Step>
          </>
        )}
      </ol>

      {named.length > 0 && (
        <div className={`mt-4 px-4 pb-1.5 pt-3.5 md:px-4.5 ${card}`}>
          <h3 className="font-mono text-xs uppercase tracking-wider text-ink-500">Names you&apos;ve watched with</h3>
          <ul className="mt-1 divide-y divide-line">
            {named.slice(0, 5).map((n) => (
              <li key={n.name} className="flex items-center justify-between gap-3 py-2">
                <span className="flex min-w-0 items-center gap-2.5 text-base text-ink-0">
                  <Avatar name={n.name} size={28} />
                  <span className="truncate font-medium">{n.name}</span>
                  <span className="shrink-0 text-sm text-ink-500">{n.viewings === 1 ? "one film" : `${n.viewings} films`}</span>
                </span>
                <button type="button" onClick={() => void inviteSomeone(username)} aria-label={`Invite ${n.name}`} className={outlinePill}>
                  Invite
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function Step({ n, title, body, children }: { n: number; title: string; body: string; children: React.ReactNode }) {
  return (
    <li className={`flex items-start gap-3.5 p-3.5 md:p-4.5 ${card}`}>
      <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-full font-mono text-sm ${n === 1 ? "bg-inverse text-ink-900" : "bg-active text-ink-0"}`}>
        {n}
      </span>
      <span className="flex h-full min-w-0 flex-1 flex-col items-start gap-1">
        <strong className="font-semibold leading-snug text-ink-0">{title}</strong>
        <span className="mb-2.5 text-sm text-ink-400">{body}</span>
        <span className="mt-auto">{children}</span>
      </span>
    </li>
  );
}
