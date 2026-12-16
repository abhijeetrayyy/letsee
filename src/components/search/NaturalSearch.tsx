"use client";

import { buildBrowseUrl } from "@/utils/browseUrl";

import { useState, useRef, useEffect, useCallback, useSyncExternalStore } from "react";
import TitleCard from "@components/ds/TitleCard";
import { Search, Mic, MicOff, SlidersHorizontal, Clock, LoaderCircle } from "lucide-react";

type SearchItem = {
  id: string;
  title: string;
  mediaType: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  year: string;
  releaseDate: string | null;
  overview: string;
  voteAverage: number;
  voteCount: number;
  genreIds: number[];
};

type ParsedInfo = {
  mediaType: string;
  genres: number[];
  yearRange: boolean;
  hasActor: boolean;
  hasDirector: boolean;
  isSimilar: boolean;
  minRating: number | null;
  language: string | null;
};

type SearchResult = {
  query: string;
  interpretation: string[];
  parsed: ParsedInfo;
  items: SearchItem[];
  total: number;
  matched: number;
};

/** What you'd type. The parser reads "film" and "movie" alike, so the copy can say films. */
const EXAMPLES = [
  { label: "thriller from 2010s", query: "thriller from 2010s" },
  { label: "action with Keanu Reeves", query: "action with Keanu Reeves" },
  { label: "sci-fi after 2020", query: "sci-fi after 2020" },
  { label: "horror like The Conjuring", query: "horror like The Conjuring" },
  { label: "romance before 2000", query: "romance before 2000" },
  { label: "French films rated 7+", query: "french film rated 7+" },
  { label: "directed by Nolan", query: "directed by Christopher Nolan" },
  { label: "top rated comedy", query: "comedy highly-rated" },
];

const RECENT_KEY = "ns_recent_searches";
const MAX_RECENT = 6;

function loadRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function saveRecent(q: string) {
  try {
    const prev = loadRecent().filter((s) => s !== q);
    const next = [q, ...prev].slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch { /* noop */ }
}

function languageName(code: string | null): string | null {
  if (!code) return null;
  const names: Record<string, string> = {
    fr: "French", es: "Spanish", de: "German", it: "Italian",
    ko: "Korean", ja: "Japanese", hi: "Hindi", zh: "Chinese",
    ru: "Russian", pt: "Portuguese",
  };
  return names[code] ?? code;
}

/**
 * How the phrase was read, as one line: the kind first (Films or Series),
 * then what the parser picked out, with a language code said as a language.
 */
function readAs(result: SearchResult): string[] {
  const lang = result.parsed.language;
  return [
    result.parsed.mediaType === "tv" ? "Series" : "Films",
    ...result.interpretation
      .filter((part) => part !== "TV shows")
      .map((part) => (lang && part === `in ${lang}` ? `in ${languageName(lang)}` : part)),
  ];
}

/** Voice search exists in this browser. False on the server, so the first render matches. */
const noSubscribe = () => () => {};
function useCanListen(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => "SpeechRecognition" in window || "webkitSpeechRecognition" in window,
    () => false,
  );
}

const chip =
  "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium text-ink-300 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover hover:text-ink-0";

/**
 * Find → "Describe it instead" (`/app/search?mode=describe`): a phrase — a
 * genre, a decade, an actor, a film it should be like — read into a TMDB
 * discover query by `/api/search/natural`. The same field, chips and poster
 * grid as the rest of Find (search/v2).
 */
export default function NaturalSearch() {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [showRecent, setShowRecent] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
  const canListen = useCanListen();

  const recent = loadRecent();

  const handleSearch = useCallback(async (q?: string) => {
    const searchQuery = q ?? query;
    if (!searchQuery.trim()) return;

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch(`/api/search/natural?q=${encodeURIComponent(searchQuery)}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Search failed");
      }
      const data: SearchResult = await res.json();
      setResult(data);
      saveRecent(searchQuery);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setLoading(false);
    }
  }, [query]);

  // Voice search
  const toggleVoice = useCallback(() => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognitionRef.current = recognition;

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setQuery(transcript);
      if (event.results[0].isFinal) {
        setListening(false);
        handleSearch(transcript);
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    setListening(true);
    recognition.start();
  }, [listening, handleSearch]);

  useEffect(() => {
    return () => { recognitionRef.current?.stop(); };
  }, []);

  // Click outside to close recent
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest("[data-recent-dropdown]")) setShowRecent(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const pick = (q: string) => {
    setQuery(q);
    setShowRecent(false);
    handleSearch(q);
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="w-full max-w-read">
        <form
          role="search"
          aria-label="Describe it"
          onSubmit={(e) => {
            e.preventDefault();
            setShowRecent(false);
            handleSearch();
          }}
          className="flex gap-2"
        >
          <div className="relative min-w-0 flex-1" data-recent-dropdown>
            <label htmlFor="describe-it" className="sr-only">
              Describe what you want to watch
            </label>
            <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-ink-500" aria-hidden />
            <input
              id="describe-it"
              ref={inputRef}
              type="text"
              enterKeyHint="search"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setShowRecent(false);
              }}
              onFocus={() => setShowRecent(true)}
              placeholder="Sci-fi after 2020 like Inception"
              className={`h-12 w-full rounded-card bg-raised pl-12 ${canListen ? "pr-12" : "pr-4"} text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus`}
            />
            {canListen && (
              <button
                type="button"
                onClick={toggleVoice}
                aria-pressed={listening}
                aria-label={listening ? "Stop listening" : "Search by voice"}
                title={listening ? "Stop listening" : "Search by voice"}
                className={`absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full transition-colors ${
                  listening ? "bg-active text-ink-0" : "text-ink-500 hover:bg-hover hover:text-ink-0"
                }`}
              >
                {listening ? <MicOff className="size-4" aria-hidden /> : <Mic className="size-4" aria-hidden />}
              </button>
            )}

            {/* Recent searches */}
            {showRecent && recent.length > 0 && (
              <div className="absolute inset-x-0 top-full z-20 mt-2 rounded-card border border-line-strong bg-overlay p-1.5 shadow-lg">
                <p className="flex items-center gap-1.5 px-2.5 pb-1 pt-1.5 font-mono text-xs uppercase tracking-wide text-ink-500">
                  <Clock className="size-3.5" aria-hidden /> Recent
                </p>
                <ul>
                  {recent.map((r) => (
                    <li key={r}>
                      <button
                        type="button"
                        onClick={() => pick(r)}
                        className="flex min-h-11 w-full items-center rounded-control px-2.5 text-left text-sm text-ink-300 transition-colors hover:bg-hover hover:text-ink-0"
                      >
                        <span className="truncate">{r}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <button
            type="submit"
            disabled={loading || !query.trim()}
            aria-busy={loading || undefined}
            className="btn-primary h-12 shrink-0 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? (
              <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
            ) : (
              <Search className="size-4" aria-hidden />
            )}
            <span className="sr-only sm:not-sr-only">Search</span>
          </button>
        </form>

        {/* Example chips */}
        <ul aria-label="Examples" className="mt-3 flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <li key={ex.query}>
              <button type="button" onClick={() => pick(ex.query)} className={chip}>
                {ex.label}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <p role="status" className="sr-only">
        {loading ? "Looking…" : result ? (result.items.length > 0 ? `${result.items.length} found` : "Nothing matched that") : ""}
      </p>

      {/* What the server said stays out of the copy: it's written for logs, not people. */}
      {error && (
        <div className="flex w-full max-w-read flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-raised px-4 py-3">
          <p className="text-sm text-ink-300">That search didn&apos;t go through.</p>
          <button type="button" onClick={() => handleSearch()} className="btn-secondary min-h-11">
            Try again
          </button>
        </div>
      )}

      {/* Loading: the grid that's coming, still. */}
      {loading && !result && (
        <ul aria-hidden className="grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <li key={i}>
              <div className="aspect-2/3 rounded-media bg-hover" />
              <div className="mt-2 h-4 w-3/4 rounded-full bg-hover" />
              <div className="mt-1.5 h-3 w-1/3 rounded-full bg-hover" />
            </li>
          ))}
        </ul>
      )}

      {/* Results */}
      {result && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <div className="min-w-0">
              <p className="text-sm text-ink-400">
                Reading it as <span className="text-ink-0">{readAs(result).join(" · ")}</span>
              </p>
              {result.items.length > 0 && (
                <p className="mt-0.5 text-xs tabular-nums text-ink-500">
                  {result.matched > 0 && result.matched < result.total
                    ? `Showing ${result.matched} of ${result.total.toLocaleString()}`
                    : `${result.total.toLocaleString()} found`}
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {result.parsed.genres.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    // Was pointing at /app/discover, which has never existed —
                    // so "Refine" 404'd. Browse is the real destination, and it
                    // can carry the media type and language this already knew
                    // about and the old link threw away.
                    const year = result.parsed.yearRange ? query.match(/\d{4}/)?.[0] : undefined;
                    window.location.href = buildBrowseUrl({
                      type: result.parsed.mediaType === "tv" ? "tv" : "movie",
                      genre: result.parsed.genres.length > 0 ? String(result.parsed.genres[0]) : undefined,
                      lang: result.parsed.language ?? undefined,
                      // Browse filters by decade, so a single year floors to one.
                      decade: year ? String(Math.floor(Number(year) / 10) * 10) : undefined,
                    });
                  }}
                  className={chip}
                >
                  <SlidersHorizontal className="size-4" aria-hidden /> Refine in Browse
                </button>
              )}
            </div>
          </div>

          {result.items.length > 0 ? (
            <ul className="grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">
              {result.items.map((item, n) => (
                <li key={item.id} className="min-w-0">
                  <TitleCard
                    eager={n < 6}
                    id={Number(item.id)}
                    title={item.title}
                    mediaType={item.mediaType === "tv" ? "tv" : "movie"}
                    imageUrl={item.posterUrl}
                    releaseDate={item.releaseDate}
                    // One meta line: the year, and TMDB's score as words, not a chip on the art.
                    year={[item.year || null, item.voteAverage > 0 ? `★ ${item.voteAverage.toFixed(1)}` : null].filter(Boolean).join(" · ") || null}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="w-full max-w-read rounded-card border border-line bg-raised px-4 py-4 text-sm text-ink-400">
              Nothing matched that. Try fewer words, or start from one of the examples above.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
