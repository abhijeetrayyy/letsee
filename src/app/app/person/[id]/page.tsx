import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Target } from "lucide-react";
import PageNav from "@components/detail/PageNav";
import PersonBody from "@components/person/PersonBody";
import LifeSection from "@components/person/LifeSection";
import { pronouns, type PersonFilm } from "@components/person/youAndThem";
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
  const aka: string[] = (person.also_known_as ?? []).filter(Boolean);

  const details = (
    <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
      <dl className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
        {life.born && (
          <div>
            <dt className="font-mono text-xs uppercase tracking-wide text-ink-500">Born</dt>
            <dd className="mt-1 text-base text-ink-0">
              <time dateTime={life.born.iso}>{life.born.label}</time>
            </dd>
            {life.age != null && <dd className="text-sm text-ink-500">{p.He === "They" ? "They're" : `${p.He}'s`} {life.age}</dd>}
          </div>
        )}
        {life.died && (
          <div>
            <dt className="font-mono text-xs uppercase tracking-wide text-ink-500">Died</dt>
            <dd className="mt-1 text-base text-ink-0">
              <time dateTime={life.died.iso}>{life.died.label}</time>
            </dd>
            {life.ageAtDeath != null && <dd className="text-sm text-ink-500">Aged {life.ageAtDeath}</dd>}
          </div>
        )}
        {life.place && (
          <div>
            <dt className="font-mono text-xs uppercase tracking-wide text-ink-500">Birthplace</dt>
            <dd className="mt-1 text-base text-ink-0">{life.place}</dd>
          </div>
        )}
        {kfd && (
          <div>
            <dt className="font-mono text-xs uppercase tracking-wide text-ink-500">Known for</dt>
            <dd className="mt-1 text-base text-ink-0">{kfd}</dd>
          </div>
        )}
        {aka.length > 0 && (
          <div className="sm:col-span-2">
            <dt className="font-mono text-xs uppercase tracking-wide text-ink-500">Also known as</dt>
            <dd className="mt-1 text-sm text-ink-300">{aka.slice(0, 6).join(" · ")}</dd>
          </div>
        )}
      </dl>
      {bio && (
        <div>
          <p className="mb-2 font-mono text-xs uppercase tracking-wide text-ink-500">In short</p>
          <LifeSection biography={bio} />
          <p className="mt-3 text-xs text-ink-500">From TMDB&apos;s biography.</p>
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
        {/* Who they are: a film band, lit by a still from the work they're known for. */}
        <header data-theme="dark" className="relative isolate overflow-hidden bg-page">
          {still?.b && (
            <div aria-hidden className="absolute inset-0 -z-10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`https://image.tmdb.org/t/p/w1280${still.b}`} alt="" className="h-full w-full object-cover opacity-45" />
              <div className="absolute inset-0 bg-linear-to-t from-page via-page/70 to-page/30" />
              <div className="absolute inset-0 bg-linear-to-r from-page via-page/60 to-transparent" />
            </div>
          )}
          <div className="mx-auto flex max-w-app flex-col gap-6 px-4 pb-10 pt-10 sm:flex-row sm:items-end sm:gap-8 sm:px-6 sm:pb-14 sm:pt-16 lg:px-8">
            <div className="w-32 shrink-0 sm:w-48">
              {person.profile_path ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`https://image.tmdb.org/t/p/h632${person.profile_path}`} alt={person.name} width={421} height={632} className="aspect-2/3 w-full rounded-card object-cover shadow-2xl ring-1 ring-inset ring-line-strong" />
              ) : (
                <div className="aspect-2/3 w-full rounded-card bg-raised ring-1 ring-inset ring-line-strong" />
              )}
            </div>
            <div className="min-w-0 max-w-read">
              {eyebrow && <p className="font-mono text-xs uppercase tracking-wider text-accent">{eyebrow}</p>}
              <h1 className="mt-2 font-display text-4xl leading-tight text-ink-0 sm:text-6xl">{person.name}</h1>
              {bio && <p className="mt-4 text-base leading-relaxed text-ink-300">{opening(bio)}</p>}
              <div className="mt-6 flex flex-wrap gap-2">
                <a href="#set" className="btn-primary min-h-11">
                  <Target className="size-4" aria-hidden />
                  Keep {p.his} films as a set
                </a>
                <a href="#you" className="btn-secondary min-h-11">
                  You and {p.him}
                </a>
              </div>
              {still && <p className="mt-6 font-mono text-xs uppercase tracking-wide text-ink-500">Still · {still.c.title}{still.c.year ? `, ${still.c.year}` : ""}</p>}
            </div>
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
