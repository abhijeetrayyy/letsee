/**
 * The frame both title pages sit in (Main, FilmPhone, Series, SeriesPhone
 * boards): what is shared is the frame, not the content.
 */

/** A small block under a bigger section: its own heading, then what it holds. */
export function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-4">
        <h3 className="font-sans text-base font-semibold text-ink-0">{title}</h3>
        {subtitle && <p className="mt-0.5 text-sm text-ink-500">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

const BACKDROP = "https://image.tmdb.org/t/p";

/**
 * The hero: a film still filling the right of the band and fading to black on
 * the left, where the title and its one row of controls sit. No poster: the
 * title's own lettering and the still already say which film this is.
 *
 * - The band is dark whatever the app's theme (`data-theme`), and the bar lies
 *   on it (`data-film-top`, which also makes room for the bar at the top).
 * - Not `overflow-hidden`: the menu in the controls opens downward and would
 *   be cut off. The picture layer clips itself, and `z-30` lifts the band
 *   above what follows (the section row is `z-20`, the app's bars `z-40`).
 * - On a phone the still is a band across the top and the words start on its
 *   fade; from `md` it takes the right three quarters of the whole height.
 *
 * Four slots, one DOM order for both layouts: who this is (`children`), the
 * card about you (`card`, a series' Up next: beside the words on a wide
 * screen, above the green button on a phone), the controls (`actions`), and a
 * last line (`foot`, your people: bottom right, or under the buttons).
 */
export function TitleHero({
  backdropPath,
  posterPath,
  card,
  actions,
  foot,
  children,
}: {
  backdropPath: string | null;
  /** Stands in, blurred, when TMDB has no still at all. */
  posterPath: string | null;
  card?: React.ReactNode;
  actions: React.ReactNode;
  foot?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div data-theme="dark" data-film-top className="relative isolate z-30 bg-page text-ink-200">
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-62.5 overflow-hidden md:bottom-0 md:left-auto md:h-auto md:w-3/4">
        {backdropPath ? (
          // The largest thing on the first screen, so it's asked for first.
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={`${BACKDROP}/w1280${backdropPath}`}
            srcSet={`${BACKDROP}/w780${backdropPath} 780w, ${BACKDROP}/w1280${backdropPath} 1280w`}
            sizes="(min-width: 48rem) 75vw, 100vw"
            alt=""
            fetchPriority="high"
            decoding="async"
            className="h-full w-full object-cover object-center md:object-top"
          />
        ) : posterPath ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={`${BACKDROP}/w342${posterPath}`} alt="" decoding="async" className="h-full w-full scale-125 object-cover opacity-60 blur-3xl" />
        ) : null}
      </div>
      {/* The fades: in from the left on a wide screen, up from the bottom everywhere, and a light shade for the bar.
          The words are as wide on a tablet as on a desk, so the narrower the window, the further the dark reaches. */}
      <div aria-hidden className="absolute inset-0 -z-10 hidden bg-linear-to-r from-page from-36% via-page/90 via-76% to-page/40 md:block lg:from-34% lg:via-page/88 lg:via-58% lg:to-transparent lg:to-86% xl:from-28% xl:via-page/82 xl:via-46% xl:to-74%" />
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-62.5 bg-linear-to-t from-page to-transparent to-60% md:h-full md:to-32%" />
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-28 bg-linear-to-b from-page/65 to-transparent" />

      <div className="relative mx-auto max-w-app px-gutter pb-6 pt-42.5 md:pb-14 md:pt-16">
        {/* A second skip link, for keyboards: past the genres, credits and
            synopsis to the first thing you can do. Invisible until focused. */}
        <a
          href="#title-actions"
          onClick={(e) => {
            // Focus, without leaving #title-actions in the address bar.
            const target = document.getElementById("title-actions");
            if (!target) return;
            e.preventDefault();
            target.focus();
          }}
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-20 focus:rounded-full focus:bg-overlay focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-ink-0 focus:shadow-lg focus:ring-1 focus:ring-line-strong"
        >
          Skip to Watch later, Log it, Pass
        </a>
        <div className={`grid grid-cols-1 gap-x-10 gap-y-4 md:gap-y-7 ${card || foot ? "lg:grid-cols-[minmax(0,1fr)_auto]" : ""}`}>
          <div className="min-w-0 md:w-140 md:max-w-full lg:col-start-1 lg:row-start-1">{children}</div>
          {card && <div className="min-w-0 empty:hidden md:w-90 md:max-w-full lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-end">{card}</div>}
          <div className="min-w-0 lg:col-start-1 lg:row-start-2">{actions}</div>
          {foot && <div className="min-w-0 empty:hidden lg:col-start-2 lg:row-start-2 lg:self-end lg:justify-self-end">{foot}</div>}
        </div>
      </div>
    </div>
  );
}
