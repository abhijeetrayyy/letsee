import Faces from "@components/ds/Faces";
import { stubWith } from "@/lib/people/stub";

/**
 * The stub: a viewing as a ticket (docs/design/SYSTEM.md §8, `Stub`; boards
 * Profile and StubBook). The product's signature object — and the perforation
 * and the stamp appear nowhere else.
 *
 * Left, the tear-off: the day in the serif, large, with the weekday over it
 * and the month under. A dashed perforation with a notch cut at each end.
 * Right: the poster, what it was and where, the title, and one line more —
 * who was there, or how much of it was watched.
 *
 * It prints the way the night went (board StubBook): a night at the cinema is
 * the dark ticket, a rewatch is stamped *Seen again*, and two people make it
 * *admit two*.
 */
export default function Stub({
  title,
  poster,
  meta,
  detail,
  words,
  date,
  people = [],
  admits = people.length + 1,
  size = "full",
  cinema = false,
  again = false,
  lazy = false,
}: {
  title: string;
  poster: string;
  /** What it was and where: "Film · at home". */
  meta?: string;
  /** One line under the title: "1h 42m", "Season 1, episodes 1 to 3". Who was there takes its place. */
  detail?: string | null;
  words?: string;
  /** Already formatted: "Fri 14 Mar". */
  date: string;
  people?: { username: string; avatarUrl: string | null }[];
  /** How many the ticket admits, when someone there isn't on letsee and so isn't in `people`. */
  admits?: number;
  size?: "full" | "compact";
  /** Watched at the cinema: printed on the dark ticket. */
  cinema?: boolean;
  /** A rewatch: stamped again. */
  again?: boolean;
  /** Below the fold: the poster loads as it nears the screen. */
  lazy?: boolean;
}) {
  const [weekday, day, month] = date.replace(/,/g, "").split(/\s+/);
  const kicker = [meta, admits > 1 ? `admit ${admits === 2 ? "two" : admits}` : null].filter(Boolean).join(" · ");
  const muted = cinema ? "text-ink-900/70" : "text-ink-500";
  const ink = cinema ? "text-ink-900" : "text-ink-0";
  const notch = "absolute left-1/2 size-4 -translate-x-1/2 rounded-full bg-page ring-1 ring-inset ring-line-strong";
  return (
    <div className={`relative flex min-h-27 w-full overflow-hidden rounded-control ring-1 ring-inset sm:min-h-29 ${cinema ? "bg-inverse ring-inverse" : "bg-raised ring-line"}`}>
      <div className="flex w-16.5 shrink-0 flex-col items-center justify-center gap-0.5 sm:w-17.5">
        {month ? (
          <>
            <span className={`font-mono text-xs uppercase leading-none tracking-wider ${muted}`}>{weekday}</span>
            <span className={`font-display text-3xl font-medium leading-none ${ink}`}>{day.padStart(2, "0")}</span>
            <span className={`font-mono text-xs uppercase leading-none tracking-wider ${ink}`}>{month}</span>
          </>
        ) : (
          <span className={`px-1 text-center font-mono text-xs uppercase leading-tight tracking-wider ${ink}`}>{date}</span>
        )}
      </div>

      {/* The perforation: a dashed rule with a notch cut at each end. */}
      <div aria-hidden className="relative w-0.5 shrink-0">
        <span className={`absolute inset-y-3 left-0 border-l-2 border-dashed ${cinema ? "border-ink-900/40" : "border-line-strong"}`} />
        <span className={`${notch} -top-2.25`} />
        <span className={`${notch} -bottom-2.25`} />
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-3 px-3.5 py-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={poster} alt="" loading={lazy ? "lazy" : undefined} className="aspect-2/3 w-13 shrink-0 rounded-media bg-hover object-cover" />
        <div className="flex min-w-0 flex-col gap-0.5">
          {kicker && <p className={`line-clamp-2 font-mono text-xs uppercase leading-snug tracking-wider ${muted}`}>{kicker}</p>}
          <p className={`line-clamp-2 text-base font-semibold leading-snug ${ink}`}>{title}</p>
          {(again || people.length > 0 || detail) && (
            <div className={`flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm ${cinema ? "text-ink-900/80" : "text-ink-400"}`}>
              {again && (
                <span className={`-rotate-6 rounded-sm border-2 px-1 font-mono text-xs font-medium uppercase leading-snug tracking-wider ${cinema ? "border-action text-action" : "border-accent text-accent"}`}>
                  Seen again
                </span>
              )}
              {people.length > 0 ? (
                <span className="flex min-w-0 items-center gap-1.5">
                  <Faces people={people} size={18} />
                  <span className="truncate">{stubWith(people.map((p) => p.username))}</span>
                </span>
              ) : (
                detail && <span className="min-w-0 truncate">{detail}</span>
              )}
            </div>
          )}
          {words && size === "full" && <p className={`line-clamp-2 font-display text-base italic leading-snug ${cinema ? "text-ink-900/80" : "text-ink-300"}`}>“{words}”</p>}
        </div>
      </div>
    </div>
  );
}

/**
 * The printed stub (board StubReveal): the ticket a log prints, upright, with
 * the night on the front and your words on the back. It lives here because
 * the perforation and the stamp belong to the stub and nowhere else.
 *
 * Drawn for a dark band (`data-theme="dark"` on a wrapper): the ticket is the
 * paper there (`bg-inverse`), and a night at the cinema prints on the dark
 * ticket, as `Stub` does. Which face shows is the caller's (`flipped`); the
 * turn is a CSS transform, instant under reduced motion.
 */
export function StubTicket({
  title,
  kicker,
  poster,
  stamp,
  number,
  corner,
  cornerSub,
  admits,
  words,
  details,
  owner,
  footer,
  cinema = false,
  flipped = false,
  stamping = false,
}: {
  title: string;
  /** "Film", "Series · seen again". */
  kicker: string;
  poster: string;
  /** "Dune: Part Two · Wed 16 Dec 2026 · Home · With sam · ★★★★". */
  stamp: string;
  /** "16·12·26". */
  number: string;
  /** "Stub · ray + sam". */
  corner: string;
  cornerSub?: string;
  admits: number;
  words?: string;
  details: { label: string; value: string; wide?: boolean }[];
  owner: { username: string; avatarUrl: string | null };
  /** "ray's stub book · December 2026". */
  footer: string;
  cinema?: boolean;
  flipped?: boolean;
  /** The stamp lands a moment after the ticket prints. */
  stamping?: boolean;
}) {
  const face = `absolute inset-0 flex flex-col overflow-hidden rounded-card backface-hidden ${cinema ? "bg-raised text-ink-0 ring-1 ring-inset ring-line-strong" : "bg-inverse text-ink-900"}`;
  const muted = cinema ? "text-ink-500" : "text-ink-900/60";
  const rule = cinema ? "border-line-strong" : "border-ink-900/20";
  const label = `font-mono text-xs uppercase tracking-wider ${muted}`;
  const tear = (
    <span aria-hidden className="relative block h-5 shrink-0">
      <span className="absolute -left-3 top-0 size-6 rounded-full bg-page" />
      <span className="absolute -right-3 top-0 size-6 rounded-full bg-page" />
      <span className={`absolute inset-x-5 top-3 border-t-2 border-dashed ${rule}`} />
    </span>
  );
  return (
    <span className={`relative block h-full w-full transform-3d transition-transform duration-700 ease-out motion-reduce:transition-none ${flipped ? "rotate-y-180" : ""}`}>
      <span className={face} aria-hidden={flipped}>
        <span className="relative block h-40 shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={poster} alt="" className="h-full w-full bg-hover object-cover" />
          <span aria-hidden className="absolute inset-x-0 top-0 h-16 bg-linear-to-b from-page/70 to-transparent" />
          <span className="absolute left-3.5 top-2.5 font-display text-lg font-medium text-ink-0">letsee</span>
          {admits > 1 && (
            <span className="absolute right-3 top-3 rounded-full bg-page/75 px-2 py-0.5 font-mono text-xs uppercase tracking-wider text-ink-0">Admit {admits === 2 ? "two" : admits}</span>
          )}
        </span>
        <span className="flex flex-col gap-0.5 px-4.5 pt-3.5">
          <span className={label}>{kicker}</span>
          <span className="line-clamp-2 font-display text-3xl font-medium leading-tight">{title}</span>
        </span>
        <span className="flex px-4.5 pt-3.5">
          <span
            className={`block -rotate-3 rounded-md border-2 px-2.5 py-1.5 font-mono text-xs font-medium uppercase leading-normal tracking-wider ${cinema ? "border-action text-action" : "border-ink-900/80 text-ink-900"} ${stamping ? "animate-stub-stamp" : ""}`}
          >
            {stamp}
          </span>
        </span>
        <span className="flex-1" />
        {tear}
        <span className="flex shrink-0 items-end justify-between gap-3 px-4.5 pb-4 pt-1">
          <span className="flex min-w-0 flex-col">
            <span className={`truncate ${label}`}>{corner}</span>
            {cornerSub && <span className="truncate font-mono text-xs uppercase tracking-wider">{cornerSub}</span>}
          </span>
          <span className="shrink-0 font-mono text-2xl font-medium tracking-wide">{number}</span>
        </span>
      </span>

      <span className={`${face} rotate-y-180`} aria-hidden={!flipped}>
        <span className="flex flex-col gap-2.5 px-5 pt-5">
          <span className={label}>Your words</span>
          {words ? (
            <span className="line-clamp-6 font-display text-xl italic leading-snug">“{words}”</span>
          ) : (
            <span className={`text-sm ${muted}`}>No words this time. Add them from its page whenever you like.</span>
          )}
        </span>
        <span aria-hidden className={`mx-5 mt-4 block border-t-2 border-dashed ${rule}`} />
        <span className="grid grid-cols-2 gap-x-3.5 gap-y-3 px-5 pt-3.5">
          {details.map((d) => (
            <span key={d.label} className={`flex min-w-0 flex-col ${d.wide ? "col-span-2" : ""}`}>
              <span className={label}>{d.label}</span>
              <span className="truncate text-sm">{d.value}</span>
            </span>
          ))}
        </span>
        <span className="flex-1" />
        {tear}
        <span className="flex shrink-0 items-center justify-between gap-3 px-4.5 pb-4 pt-1">
          <span className={`truncate ${label}`}>{footer}</span>
          <Faces people={[owner]} size={28} />
        </span>
      </span>
    </span>
  );
}
