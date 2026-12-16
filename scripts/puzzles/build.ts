/**
 * Writes Frame of the day and Cast chain puzzles, months at a time
 * (docs/design/BUILD_PLAN.md, phase 6).
 *
 *   node --no-warnings scripts/puzzles/build.ts                  # 16 Dec 2026 – 31 Jan 2027
 *   node --no-warnings scripts/puzzles/build.ts --from=2027-02-01 --to=2027-03-31
 *   PUZZLE_CACHE=/some/tmp/dir node --no-warnings scripts/puzzles/build.ts   # keep TMDB answers between runs
 *
 * (`--no-warnings` only quiets Node's note that package.json doesn't say
 * "type": "module"; the file runs either way.)
 *
 * Node runs this file directly (it strips the types; nothing here needs a
 * build step or a new dependency). It reads `TMDB_READ_TOKEN` from
 * `.env.local` and never prints it. Requests go one at a time with a gap
 * between starts and back off on 429/5xx, honouring Retry-After — the same
 * manners as src/utils/tmdbClient.ts, which this cannot import (it reads
 * `process.env` inside the app).
 *
 * Output: `src/lib/play/puzzles/<yyyy-mm>.json`, one per month touched, and
 * `src/lib/play/puzzles/months.ts`, the loader map. The browser loads a month
 * as a static chunk from the CDN (`/_next/static`, outside the proxy's
 * matcher), so a play costs no function or middleware invocation.
 *
 * Deterministic for a given TMDB state: one seeded random, no clock.
 *
 * ── Frame of the day ─────────────────────────────────────────────────────
 * Well-known films (TMDB's most-voted, worldwide and Hindi), each with a
 * textless still, a tagline that doesn't name the film, a face from the top
 * of the cast and a director. Two wrong options from the same pool: a shared
 * genre, a nearby decade, the same language family.
 *
 * ── Cast chain ───────────────────────────────────────────────────────────
 * Two well-known actors who have never shared a film (so two films is the
 * shortest road), joined by a third who has been in a well-known film with
 * each. Every wrong choice is checked against full credits, cast and crew:
 * the film really doesn't have them, the person really never worked with the
 * target.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ChainCast, ChainFilm, ChainPerson, ChainPuzzle, FramePuzzle, PuzzleFilm, PuzzleMonth } from "../../src/lib/play/types";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(ROOT, "src", "lib", "play", "puzzles");

/* ── Arguments ─────────────────────────────────────────────────────────── */

function arg(name: string, fallback: string): string {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}
const FROM = arg("from", "2026-12-16");
const TO = arg("to", "2027-01-31");
if (!/^\d{4}-\d{2}-\d{2}$/.test(FROM) || !/^\d{4}-\d{2}-\d{2}$/.test(TO) || FROM > TO) {
  console.error("Use --from=yyyy-mm-dd --to=yyyy-mm-dd, from before to.");
  process.exit(1);
}

function days(from: string, to: string): string[] {
  const out: string[] = [];
  const d = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (d <= end) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}
const DATES = days(FROM, TO);

/* ── TMDB, politely ────────────────────────────────────────────────────── */

function readToken(): string {
  const env = readFileSync(join(ROOT, ".env.local"), "utf8");
  const line = env.split("\n").find((l) => l.startsWith("TMDB_READ_TOKEN="));
  const token = line?.slice("TMDB_READ_TOKEN=".length).trim().replace(/^["']|["']$/g, "");
  if (!token) {
    console.error("TMDB_READ_TOKEN is not in .env.local.");
    process.exit(1);
  }
  return token;
}
const TOKEN = readToken();
const CACHE = process.env.PUZZLE_CACHE?.trim() || null;
if (CACHE) mkdirSync(CACHE, { recursive: true });

const GAP_MS = 70;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastStart = 0;
let calls = 0;

async function tmdb<T>(path: string): Promise<T> {
  const key = CACHE ? join(CACHE, `${createHash("sha1").update(path).digest("hex")}.json`) : null;
  if (key && existsSync(key)) return JSON.parse(readFileSync(key, "utf8")) as T;
  for (let attempt = 1; attempt <= 5; attempt++) {
    const wait = lastStart + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastStart = Date.now();
    calls++;
    let res: Response;
    try {
      res = await fetch(`https://api.themoviedb.org/3${path}`, {
        headers: { Authorization: `Bearer ${TOKEN}`, Accept: "application/json" },
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      await sleep(500 * 2 ** attempt);
      continue;
    }
    if (res.ok) {
      const body = (await res.json()) as T;
      if (key) writeFileSync(key, JSON.stringify(body));
      return body;
    }
    if (res.status === 429 || res.status >= 500) {
      const after = Number(res.headers.get("retry-after"));
      await sleep(Number.isFinite(after) && after > 0 ? after * 1000 : 500 * 2 ** attempt);
      continue;
    }
    // A 404 is an answer (a film or person TMDB no longer has), not a failure of the run.
    throw new Error(`TMDB ${res.status} for ${path.split("?")[0]}`);
  }
  throw new Error(`TMDB kept failing for ${path.split("?")[0]}`);
}

/* ── A seeded random ───────────────────────────────────────────────────── */

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(Number.parseInt(createHash("sha1").update(`${FROM}:${TO}`).digest("hex").slice(0, 8), 16));
function shuffle<T>(xs: T[]): T[] {
  const out = xs.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const round2 = (n: number) => Math.round(n * 100) / 100;
const yearOf = (date?: string | null) => (date && /^\d{4}/.test(date) ? Number(date.slice(0, 4)) : null);

/* ── TMDB shapes (only what is read) ───────────────────────────────────── */

type DiscoverFilm = { id: number; title: string; release_date?: string; genre_ids: number[]; vote_count: number; original_language: string; poster_path: string | null };
type Details = {
  id: number;
  title: string;
  original_title: string;
  release_date?: string;
  runtime: number | null;
  tagline: string | null;
  poster_path: string | null;
  belongs_to_collection: { id: number } | null;
  genres: { id: number; name: string }[];
  credits: { cast: { id: number; name: string; character: string | null; profile_path: string | null; order: number }[]; crew: { job: string; name: string }[] };
  images: { backdrops: { file_path: string; width: number; height: number; vote_count: number; vote_average: number; iso_639_1: string | null }[] };
};
type Credit = { id: number; title: string; release_date?: string; poster_path: string | null; character?: string | null; vote_count: number; genre_ids?: number[]; order?: number };
type PersonCredits = { cast: Credit[]; crew: Credit[] };
type CastRow = { id: number; name: string; character: string | null; profile_path: string | null; order: number };

/* ── Frame of the day ──────────────────────────────────────────────────── */

const ANIMATION = 16;
const DOCUMENTARY = 99;
const STOP = new Set(["the", "and", "with", "from", "part", "chapter", "movie", "film", "story", "return", "returns"]);
const words = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);

/**
 * A tagline that gives the game away: it names the film, a character, or a
 * place or brand ("Hogwarts", "Pandora", "J.K. Rowling's Wizarding World") —
 * a capitalised word mid-sentence in a line that isn't set in title case.
 */
function taglineGivesAway(tagline: string, titles: string[], characters: string[]): boolean {
  const said = ` ${words(tagline).join(" ")} `;
  for (const title of titles) {
    const t = words(title);
    if (t.length && said.includes(` ${t.join(" ")} `)) return true;
    if (t.some((w) => w.length >= 4 && !STOP.has(w) && said.includes(` ${w} `))) return true;
  }
  for (const name of characters) if (words(name).some((w) => w.length >= 4 && said.includes(` ${w} `))) return true;
  const raw = tagline.split(/\s+/).filter(Boolean);
  const titleCase = raw.filter((w) => /^[A-Z]/.test(w)).length >= raw.length * 0.75;
  if (!titleCase) {
    const COMMON = new Set(["I", "Earth", "God", "Heaven", "Hell"]);
    for (let i = 1; i < raw.length; i++) {
      const word = raw[i].replace(/[^A-Za-z.']/g, "");
      if (/^[A-Z]/.test(word) && !COMMON.has(word) && !/[.!?…]$/.test(raw[i - 1])) return true;
    }
  }
  return false;
}

/**
 * "Harry Potter and the …", "The Dark Knight Rises", "Iron Man 3", "The Amazing
 * Spider-Man": one title's main words all inside the other's. Two of them in
 * one question can only be told apart by a sequel number.
 */
const mainWords = (title: string) => words(title.split(":")[0]).filter((w) => !STOP.has(w) && !/^\d+$|^(ii|iii|iv|vol)$/.test(w));
function sameFranchise(a: string, b: string): boolean {
  const [p, q] = [mainWords(a), mainWords(b)].sort((m, n) => m.length - n.length);
  if (p.length > 1 && p[0] === q[0] && p[1] === q[1]) return true;
  return p.length > 0 && p.every((w) => q.includes(w));
}

/** English titles people in India don't use for these films. */
const TITLE_OVERRIDES: Record<number, string> = { 7508: "Taare Zameen Par" };
const titleOf = (id: number, title: string) => TITLE_OVERRIDES[id] ?? title;

async function framePool(): Promise<DiscoverFilm[]> {
  const seen = new Map<number, DiscoverFilm>();
  const lists = [
    ...[1, 2, 3, 4, 5].map((p) => `/discover/movie?sort_by=vote_count.desc&include_adult=false&include_video=false&language=en-US&page=${p}`),
    ...[1, 2].map((p) => `/discover/movie?sort_by=vote_count.desc&with_original_language=hi&include_adult=false&include_video=false&language=en-US&page=${p}`),
  ];
  for (const path of lists) {
    const { results } = await tmdb<{ results: DiscoverFilm[] }>(path);
    for (const f of results) if (f.title && yearOf(f.release_date)) seen.set(f.id, f);
  }
  return [...seen.values()];
}

function decoysFor(answer: DiscoverFilm, pool: DiscoverFilm[]): DiscoverFilm[] {
  const year = yearOf(answer.release_date) ?? 2000;
  const hindi = answer.original_language === "hi";
  const scored = pool
    .filter((f) => f.id !== answer.id && (f.original_language === "hi") === hindi && !sameFranchise(f.title, answer.title))
    .map((f) => {
      const shared = f.genre_ids.filter((g) => answer.genre_ids.includes(g)).length;
      const gap = Math.abs((yearOf(f.release_date) ?? year) - year);
      return { f, score: shared * 3 + (f.genre_ids[0] === answer.genre_ids[0] ? 3 : 0) - gap / 4 + rand() };
    })
    .sort((a, b) => b.score - a.score);
  const first = scored[0]?.f;
  const second = scored.find((s) => first && s.f.id !== first.id && !sameFranchise(s.f.title, first.title))?.f;
  return first && second ? [first, second] : [];
}

async function buildFrames(pool: DiscoverFilm[]): Promise<FramePuzzle[]> {
  const eligible = pool.filter((f) => !f.genre_ids.includes(ANIMATION) && !f.genre_ids.includes(DOCUMENTARY));
  const world = shuffle(eligible.filter((f) => f.original_language !== "hi"));
  const hindi = shuffle(eligible.filter((f) => f.original_language === "hi"));
  // About one Hindi film in four, spread through the month.
  const queue: DiscoverFilm[] = [];
  while (world.length || hindi.length) {
    for (let i = 0; i < 3 && world.length; i++) queue.push(world.shift()!);
    if (hindi.length) queue.push(hindi.shift()!);
  }

  const frames: FramePuzzle[] = [];
  const collections = new Set<number>();
  const used: string[] = [];
  const faces = new Map<number, number>();
  for (const candidate of queue) {
    if (frames.length === DATES.length) break;
    // One film per franchise in a run.
    if (used.some((t) => sameFranchise(t, candidate.title))) continue;
    let d: Details;
    try {
      d = await tmdb<Details>(`/movie/${candidate.id}?language=en-US&append_to_response=credits,images&include_image_language=null`);
    } catch {
      continue;
    }
    if (d.belongs_to_collection && collections.has(d.belongs_to_collection.id)) continue;
    const tagline = (d.tagline ?? "").trim();
    const characters = d.credits.cast.slice(0, 10).map((c) => c.character ?? "");
    if (!tagline || tagline.length > 140 || taglineGivesAway(tagline, [d.title, d.original_title, titleOf(d.id, d.title)], characters)) continue;
    const stills = d.images.backdrops
      .filter((b) => b.iso_639_1 === null && b.width >= 1280 && b.width / b.height > 1.7 && b.width / b.height < 1.8)
      .sort((a, b) => b.vote_count - a.vote_count || b.vote_average - a.vote_average);
    if (!stills.length) continue;
    const face = d.credits.cast.filter((c) => c.profile_path && c.order <= 3).sort((a, b) => a.order - b.order)[0];
    // The same face at most twice in a run.
    if (!face || (faces.get(face.id) ?? 0) >= 2) continue;
    const director = d.credits.crew.find((c) => c.job === "Director")?.name ?? null;
    const [w1, w2] = decoysFor(candidate, pool);
    if (!w1 || !w2) continue;
    if (d.belongs_to_collection) collections.add(d.belongs_to_collection.id);
    used.push(candidate.title);
    faces.set(face.id, (faces.get(face.id) ?? 0) + 1);
    frames.push({
      date: DATES[frames.length],
      film: { id: d.id, title: titleOf(d.id, d.title), year: yearOf(d.release_date), director, runtime: d.runtime || null, poster: d.poster_path },
      still: stills[0].file_path,
      crop: { x: round2(0.3 + rand() * 0.4), y: round2(0.3 + rand() * 0.35), zoom: 3 },
      genres: d.genres.slice(0, 3).map((g) => g.name),
      face: { name: face.name, character: face.character?.split(" / ")[0]?.trim() || null, profile: face.profile_path! },
      tagline,
      options: shuffle([d.id, w1.id, w2.id]),
    });
    process.stdout.write(`frame ${frames.length}/${DATES.length}\r`);
  }
  process.stdout.write("\n");
  if (frames.length < DATES.length) throw new Error(`Only ${frames.length} frames for ${DATES.length} days. Widen the pool.`);
  return frames;
}

/* ── Cast chain ────────────────────────────────────────────────────────── */

/** Actors most people would know, from both sides of the world's two biggest film industries. */
const ACTORS = [
  "Tom Hanks", "Leonardo DiCaprio", "Brad Pitt", "Scarlett Johansson", "Gary Oldman", "Zendaya", "Florence Pugh",
  "Timothée Chalamet", "Margot Robbie", "Ryan Gosling", "Emma Stone", "Christian Bale", "Cillian Murphy", "Matt Damon",
  "Natalie Portman", "Keanu Reeves", "Meryl Streep", "Denzel Washington", "Morgan Freeman", "Samuel L. Jackson",
  "Robert Downey Jr.", "Chris Evans", "Tom Hardy", "Charlize Theron", "Anne Hathaway", "Jake Gyllenhaal", "Amy Adams",
  "Joaquin Phoenix", "Adam Driver", "Saoirse Ronan", "Emma Watson", "Hugh Jackman", "Kate Winslet", "Cate Blanchett",
  "Michael Caine", "Tom Cruise", "Rami Malek", "Viola Davis", "Mahershala Ali", "Oscar Isaac", "Rachel McAdams",
  "Benedict Cumberbatch", "Tilda Swinton", "Willem Dafoe", "Bill Murray", "Edward Norton", "Julia Roberts",
  "George Clooney", "Pedro Pascal", "Jennifer Lawrence", "Bradley Cooper", "Ralph Fiennes", "Anya Taylor-Joy",
  "Austin Butler", "Robert Pattinson", "Kristen Stewart", "Ana de Armas", "Daniel Craig", "Javier Bardem",
  "Shah Rukh Khan", "Aamir Khan", "Deepika Padukone", "Priyanka Chopra Jonas", "Irrfan Khan", "Nawazuddin Siddiqui",
  "Ranbir Kapoor", "Alia Bhatt", "Ranveer Singh", "Kangana Ranaut", "Amitabh Bachchan", "Vidya Balan", "Rajkummar Rao",
  "Ayushmann Khurrana", "Pankaj Tripathi", "Anil Kapoor", "Dev Patel",
];

const NOTABLE_VOTES = 400;
const SELF = /\b(self|himself|herself|themselves|narrator)\b|uncredited|archive/i;

type Actor = ChainPerson & { hindi: boolean; all: Set<number>; notable: Map<number, Credit> };

function creditSets(credits: PersonCredits): { all: Set<number>; notable: Map<number, Credit> } {
  const all = new Set<number>([...credits.cast, ...credits.crew].map((c) => c.id));
  const notable = new Map<number, Credit>();
  for (const c of credits.cast) {
    // A cameo is not a road anyone could find: well-known films, high in the billing.
    if ((c.order ?? 99) > 15) continue;
    if ((c.vote_count ?? 0) < NOTABLE_VOTES || (c.genre_ids ?? []).includes(DOCUMENTARY) || !c.poster_path || !yearOf(c.release_date)) continue;
    if (!c.character?.trim() || SELF.test(c.character)) continue;
    if (!notable.has(c.id)) notable.set(c.id, c);
  }
  return { all, notable };
}

const role = (c?: Credit | CastRow | null) => c?.character?.split(" / ")[0]?.replace(/\s*\([^)]*\)\s*/g, " ").trim() || null;
const film = (c: Credit): ChainFilm => ({ id: c.id, title: c.title, year: yearOf(c.release_date), poster: c.poster_path });

async function actorPool(): Promise<Actor[]> {
  const out: Actor[] = [];
  const hindiNames = new Set(ACTORS.slice(ACTORS.indexOf("Shah Rukh Khan"), ACTORS.indexOf("Anil Kapoor") + 1));
  for (const name of ACTORS) {
    const { results } = await tmdb<{ results: { id: number; name: string; known_for_department: string; profile_path: string | null; popularity: number }[] }>(
      `/search/person?query=${encodeURIComponent(name)}&include_adult=false&language=en-US&page=1`,
    );
    const hit = results.filter((r) => r.known_for_department === "Acting" && r.profile_path).sort((a, b) => b.popularity - a.popularity)[0];
    if (!hit) continue;
    const credits = await tmdb<PersonCredits>(`/person/${hit.id}/movie_credits?language=en-US`);
    out.push({ id: hit.id, name: hit.name, profile: hit.profile_path, hindi: hindiNames.has(name), ...creditSets(credits) });
    process.stdout.write(`actor ${out.length}/${ACTORS.length}\r`);
  }
  process.stdout.write("\n");
  return out;
}

type Triple = { a: Actor; b: Actor; x: Actor; f1: Credit; f2: Credit; fame: number };

function triples(actors: Actor[]): Triple[] {
  const memo = new Map<string, Credit[]>();
  /** Well-known films p and q are both in, x's credit for each, most voted first. */
  const shared = (p: Actor, q: Actor, x: Actor): Credit[] => {
    const key = `${p.id}:${q.id}:${x.id}`;
    if (!memo.has(key)) {
      memo.set(key, [...p.notable.keys()].filter((id) => q.notable.has(id)).map((id) => x.notable.get(id)!).sort((m, n) => n.vote_count - m.vote_count));
    }
    return memo.get(key)!;
  };
  const out: Triple[] = [];
  for (const a of actors) {
    for (const b of actors) {
      if (a.id === b.id || [...a.all].some((id) => b.all.has(id))) continue;
      for (const x of actors) {
        if (x.id === a.id || x.id === b.id) continue;
        const one = shared(a, x, x);
        const two = shared(x, b, x);
        const f1 = one[0];
        const f2 = two.find((f) => f.id !== f1?.id);
        if (!f1 || !f2) continue;
        out.push({ a, b, x, f1, f2, fame: Math.log(f1.vote_count) + Math.log(f2.vote_count) });
      }
    }
  }
  return out;
}

const fullCredits = new Map<number, Set<number>>();
async function allFilmsOf(id: number, actors: Actor[]): Promise<Set<number>> {
  const known = actors.find((p) => p.id === id);
  if (known) return known.all;
  if (!fullCredits.has(id)) fullCredits.set(id, creditSets(await tmdb<PersonCredits>(`/person/${id}/movie_credits?language=en-US`)).all);
  return fullCredits.get(id)!;
}

/** Two of `films`, nearest in time to `year`, a little shuffled. */
function nearest(films: Credit[], year: number | null): Credit[] {
  return films
    .map((f) => ({ f, d: Math.abs((yearOf(f.release_date) ?? 2000) - (year ?? 2000)) + rand() * 6 - Math.log(f.vote_count) }))
    .sort((p, q) => p.d - q.d)
    .slice(0, 2)
    .map((s) => s.f);
}

function withAnswer<T>(right: T, wrong: T[]): { options: T[]; answer: number } {
  const options = shuffle([right, ...wrong]);
  return { options, answer: options.indexOf(right) };
}

async function buildChain(t: Triple, date: string, actors: Actor[]): Promise<ChainPuzzle | null> {
  const { a, b, x, f1, f2 } = t;
  // Step 2: others high in film1's cast who have never worked with b, in front of or behind the camera.
  const { cast } = await tmdb<{ cast: CastRow[] }>(`/movie/${f1.id}/credits?language=en-US`);
  const others = cast.filter((c) => c.order <= 12 && c.profile_path && c.id !== a.id && c.id !== x.id && role(c) && !SELF.test(c.character ?? ""));
  const wrongPeople: ChainCast[] = [];
  for (const c of others.slice(0, 6)) {
    if (wrongPeople.length === 2) break;
    const films = await allFilmsOf(c.id, actors);
    if ([...films].some((id) => b.all.has(id))) continue;
    wrongPeople.push({ id: c.id, name: c.name, profile: c.profile_path, as: role(c) });
  }
  if (wrongPeople.length < 2) return null;

  // Step 1: well-known films a is not in, from the people around the road.
  const notA = [...x.notable.values(), ...b.notable.values()].filter((f) => !a.all.has(f.id) && f.id !== f1.id && f.id !== f2.id);
  const step1 = nearest([...new Map(notA.map((f) => [f.id, f])).values()], yearOf(f1.release_date));
  // Step 3: x's other well-known films, none with b in them.
  const notB = [...x.notable.values()].filter((f) => !b.all.has(f.id) && f.id !== f1.id && f.id !== f2.id);
  const step3 = nearest(notB, yearOf(f2.release_date));
  if (step1.length < 2 || step3.length < 2) return null;

  const xIn1 = x.notable.get(f1.id)!;
  const xIn2 = x.notable.get(f2.id)!;
  return {
    date,
    from: { id: a.id, name: a.name, profile: a.profile },
    to: { id: b.id, name: b.name, profile: b.profile },
    via: { id: x.id, name: x.name, profile: x.profile },
    film1: { ...film(f1), fromAs: role(a.notable.get(f1.id)), viaAs: role(xIn1) },
    film2: { ...film(f2), viaAs: role(xIn2), toAs: role(b.notable.get(f2.id)) },
    step1: withAnswer(film(f1), step1.map(film)),
    step2: withAnswer<ChainCast>({ id: x.id, name: x.name, profile: x.profile, as: role(xIn1) }, wrongPeople),
    step3: withAnswer(film(f2), step3.map(film)),
  };
}

async function buildChains(): Promise<ChainPuzzle[]> {
  const actors = await actorPool();
  const all = triples(actors);
  console.log(`${actors.length} actors, ${all.length} two-film roads`);
  // Famous roads first, shuffled within a band so the month isn't all one cast.
  const ordered = all.map((t) => ({ t, k: t.fame + rand() * 4 })).sort((p, q) => q.k - p.k).map((s) => s.t);
  // About one road in four starts or ends in Hindi cinema.
  const queues = { hindi: ordered.filter((t) => t.a.hindi || t.b.hindi), world: ordered.filter((t) => !t.a.hindi && !t.b.hindi) };
  const ends = new Map<number, number>();
  const vias = new Map<number, number>();
  const films = new Map<number, number>();
  const pairs = new Set<string>();
  const tried = new Set<Triple>();
  const out: ChainPuzzle[] = [];
  const usable = (t: Triple) =>
    !tried.has(t) &&
    !pairs.has([t.a.id, t.b.id].sort().join(":")) &&
    (ends.get(t.a.id) ?? 0) < 2 &&
    (ends.get(t.b.id) ?? 0) < 2 &&
    (vias.get(t.x.id) ?? 0) < 2 &&
    (films.get(t.f1.id) ?? 0) < 2 &&
    (films.get(t.f2.id) ?? 0) < 2;
  while (out.length < DATES.length) {
    const first = out.length % 4 === 3 ? queues.hindi : queues.world;
    const t = first.find(usable) ?? (first === queues.hindi ? queues.world : queues.hindi).find(usable);
    if (!t) break;
    tried.add(t);
    const chain = await buildChain(t, DATES[out.length], actors);
    if (!chain) continue;
    out.push(chain);
    pairs.add([t.a.id, t.b.id].sort().join(":"));
    ends.set(t.a.id, (ends.get(t.a.id) ?? 0) + 1);
    ends.set(t.b.id, (ends.get(t.b.id) ?? 0) + 1);
    vias.set(t.x.id, (vias.get(t.x.id) ?? 0) + 1);
    films.set(t.f1.id, (films.get(t.f1.id) ?? 0) + 1);
    films.set(t.f2.id, (films.get(t.f2.id) ?? 0) + 1);
    process.stdout.write(`chain ${out.length}/${DATES.length}\r`);
  }
  process.stdout.write("\n");
  if (out.length < DATES.length) throw new Error(`Only ${out.length} chains for ${DATES.length} days.`);
  return out;
}

/* ── Write ─────────────────────────────────────────────────────────────── */

/** One puzzle per line: small, and a reviewable diff. */
function serialise(m: PuzzleMonth): string {
  const rows = (xs: unknown[]) => `[\n${xs.map((x) => JSON.stringify(x)).join(",\n")}\n]`;
  return `{"month":${JSON.stringify(m.month)},\n"frames":${rows(m.frames)},\n"chains":${rows(m.chains)},\n"pool":${JSON.stringify(m.pool)}}\n`;
}

function writeMonths(frames: FramePuzzle[], chains: ChainPuzzle[], pool: PuzzleFilm[]) {
  mkdirSync(OUT, { recursive: true });
  const months = [...new Set(DATES.map((d) => d.slice(0, 7)))];
  for (const month of months) {
    const path = join(OUT, `${month}.json`);
    // Days outside this run that an earlier run wrote for the same month stay.
    const before: PuzzleMonth | null = existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as PuzzleMonth) : null;
    const keep = <T extends { date: string }>(old: T[] | undefined, fresh: T[]) =>
      [...(old ?? []).filter((p) => !DATES.includes(p.date)), ...fresh.filter((p) => p.date.startsWith(month))].sort((p, q) => p.date.localeCompare(q.date));
    const data: PuzzleMonth = { month, frames: keep(before?.frames, frames), chains: keep(before?.chains, chains), pool };
    writeFileSync(path, serialise(data));
    console.log(`wrote ${path.slice(ROOT.length + 1)} (${data.frames.length} frames, ${data.chains.length} chains)`);
  }
  const all = readdirSync(OUT).filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).sort();
  const loader = [
    "// Written by scripts/puzzles/build.ts. Each month is its own static chunk, fetched only when a game needs it.",
    'import type { PuzzleMonth } from "@/lib/play/types";',
    "",
    "export const MONTHS: Record<string, () => Promise<PuzzleMonth>> = {",
    ...all.map((f) => `  "${f.slice(0, 7)}": () => import("./${f}").then((m) => m.default as unknown as PuzzleMonth),`),
    "};",
    "",
  ].join("\n");
  writeFileSync(join(OUT, "months.ts"), loader);
}

const filmPool = await framePool();
console.log(`${filmPool.length} films in the pool`);
const frames = await buildFrames(filmPool);
const chains = await buildChains();
const guessPool: PuzzleFilm[] = filmPool
  .map((f) => ({ id: f.id, title: titleOf(f.id, f.title), year: yearOf(f.release_date) }))
  .sort((a, b) => a.title.localeCompare(b.title));
writeMonths(frames, chains, guessPool);
console.log(`${calls} TMDB requests${CACHE ? " (the rest from the cache)" : ""}.`);
