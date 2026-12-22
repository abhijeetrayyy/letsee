import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import PageNav from "@components/detail/PageNav";
import CameFrom from "@components/person/CameFrom";
import PersonBody from "@components/person/PersonBody";
import LifeSection from "@components/person/LifeSection";
import { knownByLine, pronouns, type PersonFilm } from "@components/person/youAndThem";
import { getPerson } from "@/utils/person/fetch";
import { tmdbMissing } from "@/utils/tmdb";
import { buildCredits, toWorkCredits } from "@/utils/person/model";
import { definingWork } from "@/utils/person/rank";
import { personLife } from "@/utils/person/dates";
import JsonLd from "@components/seo/JsonLd";
import { personLd, breadcrumbLd } from "@/utils/structuredData";
import { personPath } from "@/utils/urls";
/** Impersonal HTML; see the movie page for why this is cached. */
/**
 * A day, not an hour.
 *
 * Raised from 3600 after the deployment pause, and the reason it is safe is
 * that this cached HTML holds almost nothing that changes: TMDB facts, the
 * credits, the structured data. Everything live on the page — who is here,
 * your rating, watch providers, the takes — is fetched by the client after
 * hydration and is never part of what gets cached.
 *
 * So the trade is 24x fewer renders against a TMDB fact being at most a day
 * old, and TMDB facts do not change hourly. A deploy invalidates the whole
 * cache anyway, so the staleness window only ever runs from the last deploy.
 */
/**
 * A week. This is TMDB data about a finished thing — a cast list, a runtime, a
 * release year — and it does not change on any cadence a person would notice.
 *
 * The number is a write frequency, not a freshness setting. Every time this
 * window expires and the page is requested again, Vercel bills another ISR
 * write unit. At 24h a page somebody visits weekly costs 7 writes a week; at
 * 7d it costs 1. That difference was invisible next to crawler traffic and is
 * most of the remaining bill without it.
 *
 * Redeploy to purge if TMDB corrects something and the wait is too long.
 */
export const revalidate = 604800;

/** Empty on purpose — see the movie page: this is what enables ISR. */
export async function generateStaticParams() {
  return [];
}

const TMDB_IMAGE = "https://image.tmdb.org/t/p";

/** Matches the movie/TV routes. The old `split("-")[0]` was a second convention. */
function numericId(raw: string): string | null {
  const m = String(raw).match(/^\d+/);
  return m ? m[0] : null;
}

type PageProps = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const n = numericId(id);
  if (!n) return { title: "Person" };
  // `getPerson` is React.cache'd, so this shares the page's single request
  // rather than paying a second throttle slot and a second parse.
  const p = (await getPerson(n)).data;
  if (!p?.name) return { title: "Person" };

  const bio = typeof p.biography === "string" ? p.biography.trim() : "";
  const description = bio ? bio.slice(0, 160) + (bio.length > 160 ? "…" : "") : `Profile for ${p.name}`;
  const image = p.profile_path ? `${TMDB_IMAGE}/w500${p.profile_path}` : undefined;

  return {
    title: `${p.name}`,
    description,
    // Three URLs served identical content and none declared a canonical. It
    // now names the slugged form, so an index consolidates on the URL that
    // carries the name rather than the bare id.
    alternates: { canonical: personPath(n, p.name) },
    openGraph: {
      type: "profile",
      title: `${p.name}`,
      description,
      url: personPath(n, p.name),
      ...(image && { images: [{ url: image, width: 500, height: 750, alt: p.name }] }),
    },
    twitter: { card: "summary_large_image", title: p.name, description },
  };
}

const DEPARTMENT: Record<string, string> = {
  Acting: "Actor",
  Directing: "Director",
  Writing: "Writer",
  Production: "Producer",
  Sound: "Composer",
  Camera: "Cinematographer",
  Editing: "Editor",
  Art: "Production designer",
  "Costume & Make-Up": "Costume designer",
  Creator: "Creator",
};

/** The first two sentences of a biography, for the hero; the rest is in Details. */
function opening(bio: string): string {
  const flat = bio.replace(/\s+/g, " ").trim();
  const sentences = flat.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [flat];
  let out = "";
  for (const sentence of sentences) {
    if (out && (out + sentence).length > 280) break;
    out += sentence;
    if (out.length > 160) break;
  }
  return out.trim();
}

type RawCredit = { id?: number; media_type?: string; genre_ids?: number[]; backdrop_path?: string | null };

/**
 * A person (BUILD_PLAN.md phase 4; the Person and PersonPhone boards): who
 * they are, then everything about you and them — what you've seen and where
 * you know them from, their career by decade with your marks, what to watch
 * of theirs next and why, who they keep working with, their work as a set —
 * and the facts at the end.
 *
 * The cached HTML carries TMDB's facts and their credits once; everything
 * personal is worked out in the browser from marks already there
 * (components/person/PersonBody), and "Often with" comes from its own
 * edge-cached route when it nears the screen, so this render no longer waits
 * on a fourteen-title fan-out.
 */
export default async function PersonPage({ params }: PageProps) {
  const { id } = await params;
  const n = numericId(id);
  if (!n) return notFound();

  const result = await getPerson(n);
  const person = result.data;
  // Not found only when TMDB says so. A timeout or a 5xx throws instead: a
  // thrown render isn't cached, so the next visit tries again — where a
  // "not found" here used to be kept for days after one bad moment at TMDB.
  if (!person) {
    if (tmdbMissing(result)) return notFound();
    throw new Error(result.error ?? "TMDB didn't answer");
  }
  if (!person.name) return notFound();

  const rawCast: RawCredit[] = person.combined_credits?.cast ?? [];
  const rawCrew: RawCredit[] = person.combined_credits?.crew ?? [];
  const credits = buildCredits(person.combined_credits?.cast ?? [], person.combined_credits?.crew ?? []);
  const work = toWorkCredits(credits);
  const life = personLife(person);
  const kfd: string | null = person.known_for_department ?? null;
  const birthYear = life.born ? Number(life.born.iso.slice(0, 4)) : null;
  const gender: number | null = typeof person.gender === "number" ? person.gender : null;
  const p = pronouns(gender);

  // The grid's credits, with what the page's sections also read: the year, the billing, the genres.
  const genres = new Map<string, number[]>();
  for (const r of [...rawCast, ...rawCrew]) {
    if (r.id && (r.media_type === "movie" || r.media_type === "tv") && r.genre_ids?.length && !genres.has(`${r.media_type}:${r.id}`)) genres.set(`${r.media_type}:${r.id}`, r.genre_ids.slice(0, 3));
  }
  const byKey = new Map(credits.map((c) => [`${c.mediaType}:${c.id}`, c]));
  const films: PersonFilm[] = work.work.map((w) => {
    const c = byKey.get(`${w.mediaType}:${w.id}`);
    const g = genres.get(`${w.mediaType}:${w.id}`);
    return { ...w, year: c?.year ?? null, ...(c?.order != null ? { order: c.order } : {}), ...(g ? { genres: g } : {}) };
  });

  // The hero's still: a backdrop from the film they're best known for, already in the payload.
  const defining = definingWork(credits, kfd ?? undefined, 6);
  const still = defining.map((c) => ({ c, b: rawCast.find((r) => r.id === c.id && r.media_type === c.mediaType)?.backdrop_path ?? rawCrew.find((r) => r.id === c.id && r.media_type === c.mediaType)?.backdrop_path })).find((x) => x.b);
  const country = life.place ? life.place.split(",").pop()!.trim() : null;
  const years = films.map((f) => f.year).filter((y): y is number => !!y && (!birthYear || y >= birthYear + 3));
  const since = years.length ? Math.min(...years) : null;
  const eyebrow = [kfd ? DEPARTMENT[kfd] ?? kfd : null, country, since ? `work since ${since}` : null].filter(Boolean).join(" · ");
  const bio = typeof person.biography === "string" ? person.biography.trim() : "";
  const knownBy = knownByLine(defining, kfd);
  const born = life.born ? `Born ${life.born.label}${life.place ? ` in ${life.place}` : ""}.` : null;
  const aka: string[] = (person.also_known_as ?? []).filter(Boolean);

  const facts: { label: string; value: React.ReactNode; note?: string | null }[] = [
    ...(life.born
      ? [{ label: "Born", value: <time dateTime={life.born.iso}>{life.born.label}</time>, note: life.age != null ? `${p.hes[0].toUpperCase()}${p.hes.slice(1)} ${life.age}` : null }]
      : []),
    ...(life.died ? [{ label: "Died", value: <time dateTime={life.died.iso}>{life.died.label}</time>, note: life.ageAtDeath != null ? `Aged ${life.ageAtDeath}` : null }] : []),
    ...(life.place ? [{ label: "Birthplace", value: life.place.split(",")[0].trim(), note: life.place.split(",").slice(1).join(",").trim() || null }] : []),
    ...(kfd ? [{ label: "Known for", value: kfd }] : []),
    ...(aka.length ? [{ label: "Also known as", value: aka[0], note: aka.slice(1, 5).join(" · ") || null }] : []),
  ];

  // A line each on a phone; ruled cells, two or three across, beside the biography on a wide screen.
  const details = (
    <div className="flex flex-wrap items-start gap-x-10 gap-y-8">
      <dl className="grid min-w-0 grow-999 basis-140 border-t border-line-strong sm:grid-cols-2 xl:grid-cols-3">
        {facts.map((f) => (
          <div key={f.label} className="flex min-w-0 justify-between gap-4 border-b border-line py-3 sm:flex-col sm:justify-start sm:gap-0.5 sm:py-3.5 sm:pr-4">
            <dt className="shrink-0 text-sm text-ink-500 sm:font-mono sm:text-xs sm:uppercase sm:tracking-wider">{f.label}</dt>
            <dd className="min-w-0 max-sm:text-right">
              <span className="block text-sm text-ink-0 sm:text-lg sm:font-medium sm:leading-snug">{f.value}</span>
              {f.note && <span className="block text-sm text-ink-500">{f.note}</span>}
            </dd>
          </div>
        ))}
      </dl>
      {bio && (
        <div className="min-w-0 grow basis-80">
          <p className="mb-2.5 font-mono text-xs uppercase tracking-wider text-ink-500">In short</p>
          <LifeSection biography={bio} />
          <p className="mt-2.5 text-xs text-ink-500">From TMDB&apos;s biography.</p>
        </div>
      )}
    </div>
  );

  return (
    <>
      <JsonLd
        data={[
          personLd(person),
          breadcrumbLd([
            { name: "People", path: "/app/search?scope=people" },
            { name: person.name, path: personPath(person.id, person.name) },
          ]),
        ]}
      />
      <div className="min-h-screen bg-page">
        {/* Who they are: a wide still from the work they're known for, falling
            away to black behind the portrait and the name (boards Person and
            PersonPhone). */}
        <header data-theme="dark" data-film-top className="relative isolate overflow-hidden bg-page">
          {still?.b && (
            <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-59 sm:left-auto sm:h-full sm:w-3/4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`https://image.tmdb.org/t/p/w1280${still.b}`} alt="" className="h-full w-full object-cover object-[60%_30%]" />
              <div className="absolute inset-0 bg-linear-to-r from-page from-8% via-page/80 via-38% to-page/5 max-sm:hidden" />
              <div className="absolute inset-0 bg-linear-to-t from-page to-page/30 sm:to-transparent sm:to-35%" />
            </div>
          )}
          <div className={`relative mx-auto max-w-app px-gutter pb-6 sm:pb-18 sm:pt-10 ${still?.b ? "pt-29" : "pt-6"}`}>
            <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3.5 sm:flex sm:items-end sm:gap-9">
              {person.profile_path ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`https://image.tmdb.org/t/p/h632${person.profile_path}`}
                  alt={person.name}
                  width={421}
                  height={632}
                  className="aspect-4/5 h-auto w-24 shrink-0 self-end rounded-control object-cover object-[50%_15%] shadow-2xl ring-3 ring-page sm:w-52 sm:rounded-card sm:ring-0"
                />
              ) : (
                <div className="aspect-4/5 w-24 shrink-0 rounded-control bg-raised ring-1 ring-inset ring-line-strong sm:w-52 sm:rounded-card" />
              )}
              {/* On a phone these are the grid's own rows: the name beside the portrait, the rest the full width under it. */}
              <div className="contents sm:flex sm:min-w-0 sm:max-w-read sm:flex-1 sm:flex-col sm:gap-4">
                <CameFrom films={films} hes={p.hes} he={p.he} as="pill" />
                <div className="flex min-w-0 flex-col gap-1 self-end pb-1 sm:gap-4 sm:self-auto sm:pb-0">
                  {eyebrow && <p className="font-mono text-xs uppercase tracking-wider text-ink-400">{eyebrow}</p>}
                  <h1 className="font-display text-4xl leading-none text-ink-0 sm:text-6xl">{person.name}</h1>
                </div>
                {knownBy && <p className="col-span-2 text-pretty font-display text-xl italic leading-snug text-ink-0 sm:text-2xl">{knownBy}</p>}
                {(bio || born) && <p className="col-span-2 text-pretty text-sm leading-relaxed text-ink-400 sm:text-base">{bio ? opening(bio) : born}</p>}
                <CameFrom films={films} hes={p.hes} he={p.he} as="card" />
                <div className="col-span-2 flex flex-wrap gap-2.5 sm:mt-1">
                  <a href="#set" className="btn-primary h-11.5 px-5 text-sm">
                    <Plus className="size-4" aria-hidden />
                    Keep {p.his} films as a set
                  </a>
                  <a href="#you" className="btn-secondary h-11.5 bg-raised/60 px-4.5 text-sm hover:bg-hover">
                    You and {p.him}
                  </a>
                </div>
              </div>
            </div>
            {still && (
              <p className="absolute right-gutter top-4 max-w-3/5 truncate font-mono text-xs uppercase tracking-wider text-ink-400 sm:bottom-8 sm:top-auto sm:max-w-1/3 sm:text-ink-500">
                <span className="max-sm:hidden">Still · </span>
                {still.c.title}
                {still.c.year ? `, ${still.c.year}` : ""}
              </p>
            )}
          </div>
        </header>

        <PageNav
          links={[
            { id: "you", label: `You and ${p.him}` },
            { id: "career", label: `${p.His} career` },
            { id: "next", label: `Next from ${p.him}` },
            { id: "often", label: "Often with" },
            { id: "set", label: "The set" },
            { id: "details", label: "Details" },
          ]}
        />

        <PersonBody
          personId={person.id}
          name={person.name}
          profilePath={person.profile_path ?? null}
          department={kfd}
          gender={gender}
          birthYear={birthYear}
          films={films}
          otherTitles={work.otherTitles}
          details={details}
        />
      </div>
    </>
  );
}
