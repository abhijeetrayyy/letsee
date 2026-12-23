# Building the canvas: the plan in phases

Written 16 December 2026. The design is the canvas at https://claude.ai/artifact/JZWC6yyMahfL9KnNVUv634 (55 boards; the "Start here" map and the "How a click goes" journeys sit at the top). This plan turns those boards into the app. It stands on `PHILOSOPHY.md`, keeps the cost guardrails in `EXECUTION.md` §4 and the definition of done in `EXECUTION.md` §5, and replaces the tab and page decisions in `PAGES.md` §0 where they differ.

## Progress (16 December 2026)

All eight phases are built in the working tree (not committed). Migrations 128 (film of the year), 129 (spoiler shield), 130 (game results) and 131 (club votes) are applied to production. Type check clean, 657 tests pass, design ratchet 0, lint 0 errors.

| Phase | State | Checked in the browser as the owner |
|---|---|---|
| 1. Title pages | built | film, series (season map, shield), episode, cast sheet |
| 2. Log it and the loop | built | Log sheet, log details (nothing saved) |
| 3. Your 2026, stub book, year card | built | story, stub book, year card, Home card |
| 4. Home, Find, Person, tabs | built | Home, Find ("bardem"), person page, five tabs |
| 5. People and Decide | built | People, a room, Decide setup (nothing sent) |
| 6. Play | built | hub (first clue now at least 5× zoom) |
| 7. You, first run, front door | built | profile; front door and sign-up fetched signed out |
| 8. Clean up | done | dead helpers, modules and a route removed; every retired URL redirects |

### Hardening pass (same day)

- **Sideways scroll.** A grid with no column template sized its one column to its widest child, so the clips rows, Home's "In cinemas" list and anything truncated pushed the whole page sideways. `globals.css` now gives every bare `.grid` a single shrinkable column (`minmax(0, 1fr)`); any `grid-cols-*` still wins.
- **Buttons.** `.btn-primary/secondary/ghost` moved from the utilities layer to components, so a utility beside one (`h-12`, `text-base`, `text-danger`) finally applies.
- **Sheets** rise in (300 ms, ease-enter; off under reduced motion), and return focus to what opened them even when a field inside took focus first.
- **The last pre-redesign components were rebuilt on the system:** where to watch, your people's ratings, the save note, one share sheet (ShareModal deleted), clips player, gallery and lightbox (its controls were invisible in the light theme), the lower title-page cards, episode marking (bigger targets on touch), followers and following (now a sheet with faces and follow buttons), Edit your four, Picks, New list, Block and Report (real confirmations, no `prompt()`), Numbers, Everything watched, the episode calendar, the old year card, Describe it, a person's credit filters, group talk, likes, import, the route skeletons, error and 404 pages, sign-in screens, the country picker. Unused `sendCard`, `Discover` and spinner skeleton exports are gone. The brand is "letsee" in every title and the web manifest.
- **Migration 132** fixes club votes: 131's insert policy counted its own table, which Postgres refuses as infinite recursion, so no film could ever be added to a vote. `tests/invariants/policies-do-not-recurse.test.ts` now replays every policy and fails on any such loop.
- **Write paths** were exercised as real users in rolled-back transactions (27 checks: log, status, take, game result, year pick, spoiler shield, room events, Decide votes, group votes, and that strangers read none of it).
- Fixed: a hydration error from the quick-mark button on streamed title rows; the person page's key warning; an unkeyed array in a person's credits; a viewing deleted on one tap (now asks first).

Still open: the swipe duel uses buttons, not gestures; `profile_show_diary` is not enforced by RLS (an existing gap, worth its own fix); `LogViewing`'s own form is unreachable (its only caller hides it); Asks can be answered but nothing in the UI starts one (`rooms/YourAsks.tsx`, `ds/AskSheet.tsx` are unmounted).

### Fidelity pass (22 December 2026)

The phases built the features; the look had drifted from the boards. Every board was rendered beside the app and the app brought to it.

- **Shared:** `max-w-app` is 1440px with one gutter class, `px-gutter`. The top bar lies on a page's film (`data-film-top`; `data-film-page` for a page dark all the way down; `data-film-story` hides the bars), with no script for the first paint. On phones, inner pages have a round back button and Find, People and Play start with their own title; `ds/PhoneBar` puts a page's controls in the bar. `bg-shade-1..5` are the season map's greens.
- **Pages:** film and series tops (one row of controls, no poster), media band, season map, episode page, Play dark throughout, the front door piece by piece, sign up, welcome, Home, Find's results panel, profile, person, lists, settings, supporter, the year story, People as one panel, rooms, Decide (a real drag, by pointer events), and every sheet.
- **Bugs found on the way:** the front door's hydration error (a block inside a paragraph), "Often with" counting jobs instead of films, the squeezed release facts, Today's game unreadable beside a column, and faces that showed empty when a picture failed.
- **Compare again:** the boards are the Design artifact in README; render them beside the app before calling a page done. A page that works and shares the style can still be the wrong page.

Kept although the boards differ: the two-circles mark, and "Add watched" on the desktop button. Left out for want of data: awards, billing notes, how far ahead a friend is, Google sign-in, Terms and Privacy pages, spreadsheet import, an offline screen.

Privacy, still open: a save's note (`user_media_status.save_note`) is readable through the API by anyone who can see the profile (none exist yet); the stub book ignores `profile_show_diary`, which Settings has no switch for.

### Notes and the diary answer to their owner (22 December 2026)

- **A save's note and plan are the owner's alone.** They're read through `my_save_plans()`; whoever a save is with learns only that, through `saves_with_me()`. The note is no longer copied onto the pass a save makes when it names someone.
- **Settings → Privacy → Show your diary** is back, and the database enforces it (`diary_visible_to_viewer`). Off: others see what you've watched and are watching, not the days, places, people or episodes. Exceptions: someone you named on a night keeps that night; a group watching a series together keeps your place in that series; a year you've shared stays shared.
- **Two migrations, in order.** 133 adds the rules. 134 takes the note and plan columns off the readable row, and only runs once the code that uses 133 is live.
- **Known limit.** `user_media_status.updated_at` (when a mark last changed) and the day on a row with a published take are still readable through the API with the diary off. The app shows neither.

### People, rebuilt around people (23 December 2026)

The owner: people, activity and finding people were the weakest part of letsee. People opened on an inbox, Find people was a separate page nothing led to, and Activity was a log. Now:

- **People → Everyone · Rooms · Activity.** Everyone is the page the tab opens (PAGES.md §2); Rooms is the People board, unchanged; Find people folded into Everyone.
- **A tap counts.** Most people only ever tap Watched, which makes no dated viewing. Home's "Your people this week", group rooms and other people's profiles read dated logs alone, so those people looked as if they'd watched nothing. They now read both (`mergeWeek`, `WatchedLately`). A quiet week shows the last things your people watched.
- **Following someone does something.** Home shows everyone you follow, not only people who follow you back.
- **Other people's profiles:** what they watched, the favourites you both made, folds only when there's something in them, one honest line for someone who hasn't marked anything, and long names that don't break.
- **A room with nothing in it** offers films to start from. **Blind four** lost its tally of people met and followed.
- **Pictures.** A photo from your phone or computer, cut to a small square before it leaves the device, in the `avatars` bucket (migration 135). A deleted account takes its picture with it. The same migration stops a private profile's four being readable through the API.
- **Faces and Follow match the boards:** one letter, and a filled *Following* with a tick. A follow that fails says so.

Open: **the nightly jobs have never run in production** (`catalog_scans` and `episode_announcements` are empty; taste was last worked out by hand on 11 September): `CRON_SECRET` is most likely missing in Vercel. *Your 2026* still counts dated logs only: a tap says a film was seen, not when.

## How the phases are cut

- **Each phase ships on its own and leaves the app whole.** No feature flag; a phase is done when its boards are live, its old pages redirect, and its checks pass.
- **Order:** the loop people use every day first (title pages, then logging), then the one piece with a deadline (Your 2026 must be live before the year ends), then the shell change, then the new social and play parts, then the rest, then deletion.
- **Most of it exists.** The Log sheet is already search first; stubs, passes, rooms, group rooms, households, Tonight sessions and votes, sets, lists with notes, takes with visibility, imports, year reviews, the supporter pledge and the episode spoiler gate are all in the code. Much of this plan is reshaping and joining them up.
- **New data costs nothing per view.** Everything new is one of: static files built by a script (puzzles), computed in the browser from data the page already has (why this for you, fits tonight, year card), cached at the edge per title or per person and shared by every user (season map, person work, mood threads), or one read when a room opens. No new cron, no prefetch, nothing crawlable, no Next data-cache writes for TMDB payloads.
- **The journeys board is the test plan.** Each of its twelve journeys becomes one end-to-end path (run locally or in GitHub Actions, never against a Vercel deployment).

## At a glance

| Phase | What ships | Size | Database |
|---|---|---|---|
| 1. Title pages | film, series, episode, full cast sheet, spoiler shield | L | 129 |
| 2. Log it and the loop | green Log button, Log sheet, log details, the stub print, Pass and Mark sheets | M | none |
| 3. Your 2026 and the stub book | the year story (built 16 Dec), stub book, year card | M | 128 (applied) |
| 4. Home, Find, Person and the new tabs | Home evening and morning, the queue that replaces Up next, Find, person pages | L | none |
| 5. People and Decide tonight | rooms with pinned cards, friend rooms, the Decide duel | M | none |
| 6. Play | the Play tab, Frame of the day, Cast chain, Who said it? | L | 130 |
| 7. You, first run, front door | profile, shared list, Settings, Supporter, first run, landing | M | none |
| 8. Clean up | redirects, deletions, audit, docs | S | none |

Sizes are rough, for one person building with an agent: S a day or two, M about a week, L about two weeks. **Phase 3 has a date: live by Wednesday 23 December**, so it can be built alongside phases 1 and 2 and cut down (drop RecapPeople) if it runs late.

---

## Phase 1 — Title pages

**Boards:** Main (film, desktop), FilmPhone, Series, SeriesPhone, EpisodePhone, CastSheet.

**Reuse:** `MovieDetailClient` and `TvDetailClient` sections; `components/detail/` (AtAGlance, Availability, CastRow, CreditsDirectory, CrewBlock, FansAlsoLove, MediaGallery, VideoShelf, ReleaseTimeline, SeasonBrowser, ProgressRibbon, TmdbReviews, TheRoom, WeWatched); `components/sets` (KeepSet, PersonSet); `components/tv/EpisodeSpoilerGate`; `HouseholdPositions`; `/api/collection`, `/api/person-work`, `/api/series-runtime`, `/api/tv-season-episodes`, `/api/watch-providers`, `/api/because`.

**Build:**
- **Why this, for you:** a strip of up to four reasons computed in the browser from marks the page already loads: you've seen the earlier part, how many of the director's films are in your diary, a cast member in your favourites, the next part opening in cinemas. Nothing shown when there is no real reason.
- **Faces you know:** cast ordered by where you've seen them. `/api/person-work` (edge-cached per person, shared by everyone) intersected with your watched set in the browser, after first paint, at most twelve lookups, lazy below the fold.
- **Does it fit tonight:** runtime as clock times from the device clock. No server work.
- **Watch order** from the collection, the **makers shelf** with your seen marks and Keep as a set, and **More like this, with a reason on each** (same director, same composer, same themes from keywords, loved together from FansAlsoLove) with reason filters. One ranking file, `utils/title/related.ts`.
- **How it came out:** the release story and the country table from `release_dates` (add it to the title fetch if it isn't there).
- **Series:** the **season map** from a new `/api/season-map` that returns only rating, runtime and finale per episode, CDN-cached like `series-runtime` (never cache the per-season payloads). Episode list with season tabs, which replaces the season page. Your pace ("one a night, done 17 Jan") and the recap of only what you've seen.
- **Spoiler shield:** one setting, on by default, read by one hook built from `EpisodeSpoilerGate`. It hides future episode titles, stills and synopses, cast episode counts, friends' notes past your episode, and trailers for later seasons.
- **Full cast sheet** over the title page replaces `/movie/[id]/cast` and `/tv/[id]/cast` (the old URLs open the page with the sheet up).

**Database:** migration **129**, `users.spoiler_shield boolean not null default true`.

**Done when:** EXECUTION §5 for both title routes; the shield hides every future title, still and count with the setting on, and shows them with it off; Faces you know never blocks first paint. Needs a ruling on the phone height budget (below).

## Phase 2 — Log it and the loop

**Boards:** LogSearch, LogDetails, StubReveal, PassSheet, MarkSheet, TakePhone; the green Log button on every phone screen.

**Reuse:** `ds/LogItSheet` (already search first), `ds/LogSheet`, `ds/LogTogetherSheet`, `ds/Stub`, `ds/StubPicture`, `ds/PassSheet`, `ds/PassToButton`, `ds/Mark`, `ds/MarkTiles`, `ds/QuickMarks`; `viewings` (`place`, `rewatch`), `viewing_companions`, `takes.visibility`, `user_media_status.save_for`, `save_for_date`, `save_with_user_id` and `save_with_name` (already there, never shown), `share_links`, `/api/quick-add/bulk`.

**Build:**
- The likeliest things first in the Log sheet: tonight's pick, the next episode, something part-way through, something passed to you.
- **Log many** inside the same sheet; Quick add's page goes away.
- One details screen: when, where, who with (including someone not on letsee), rewatch, half stars, words, and who can read them.
- **The stub print:** the printed ticket with a perforated edge and a stamp, a tap to flip it, CSS only, reduced motion respected. It lands in the diary.
- **Pass sheet:** pass to a person or to a group as a pick for its vote, plus "Copy a link" (replaces `/app/links`).
- **Mark sheet:** Save it for (tonight, this weekend, someday) and with whom, from the existing columns, and "Thank priya" when the title was passed to you.
- **The green Log button** on phones replaces the top-bar Log action.

**Database:** none.

**Done when:** logging anything takes three taps or fewer from any screen, every write has Undo, and a saved log shows as a stub in the diary and in a companion's "I was there" request.

## Phase 3 — Your 2026, the stub book and the year card (live by Wed 23 Dec)

**Boards:** RecapCover, RecapNumbers, RecapPeople, RecapFilm, StubBook, YearCard.

**Reuse:** `year_reviews`, `/api/year-review`, `YearInReviewCard`, `RecapEditor`, `RecapHeader`, `/api/profile/stats`, `DiaryCalendar`, `ds/Stub`.

**Build:**
- **A four-screen story player** with tap zones, progress bars, close and share.
- **Honest numbers:** titles brought in from your past are counted apart from titles logged as you watched.
- **Film of the year** is chosen by you, never picked for you.
- **A share card image,** made on request, cached at the edge, never crawlable.
- **The stub book page,** grouped by month, with filters and the four stub kinds. It replaces the profile month and year pages.
- **The year card:** prompts kept in a static file, filled in the browser from this year's live logs only (imports don't count, or the card fills itself).

**Database:** **128** (applied 16 Dec 2026): `year_reviews.film_item_id`, `film_item_type`, `film_item_name`, `film_image_url` for the film of the year. No `viewings.source` column after all: the 2026 catch-ups were typed in by hand, dated the day they were typed, with no import job behind them, so a flag would have had nothing to read. `utils/yearStory.ts` names a day with six or more finished titles a day of catching up instead, and counts a series followed episode by episode once, on its latest episode.

**Done when:** a person with imports sees their imports named as such, and the numbers match the diary.

**If time runs short,** RecapPeople waits until next year, when watched-with logs exist.

## Phase 4 — Home, Find, Person and the new tabs

**Boards:** Home, HomePhone, HomeMorning, Find, FindPhone, Person, PersonPhone; the shell on every board.

**Reuse:**
- Home v2 (the three questions), `ds/UpNextRows`
- `/api/continue-watching`, `/api/show-next`, `/api/because`, `/api/browse`
- search with "did you mean" (`lib/search/correct.ts`), the QuickSearch panel, `NewOnYourServices`
- `taste_neighbours`, for people to find
- the person page, `PersonSet` and `/api/person-work`

**Build:**
- **The Tonight hero.** It shows only in the evening, and only when two people really both want the same thing (from `save_with` or households). It opens Decide.
- **The morning-after card.** It shows when last night's locked-in pick has no log yet. "Yes, log it" opens the details screen already filled in.
- **What you're watching** absorbs Up next: the queue, next episodes, and the Watch later shelf.
- **Find:**
  - mood threads built from TMDB keywords (edge-cached per thread)
  - in cinemas for your region (edge-cached)
  - series back this week, crossed with what you follow
  - people to find from shared favourites, never a percentage
- **Person:**
  - "You and Javier Bardem": what you've seen, and where you know them from
  - a career timeline by decade
  - next films from them, each with a reason
  - "Often with", edge-cached per person, built from their top films' credits
  - their films kept as a set
- **The new tabs** are Home, Find, People and You. Play joins in phase 6. Search is renamed Find. The Up next tab goes: `/app/up-next` redirects to Home's queue, and Later moves to You.

**Database:** none.

**Done when:** no screen links to Up next, Home's first card matches the hour, and Find's "did you mean" still passes its tests.

## Phase 5 — People and Decide tonight

**Boards:** People, PeoplePhone, RoomPhone, RoomSam, RoomAman, RoomNeha, GroupRoomPhone, DecideSetup, DecideSwipe, DecideMatch.

**Reuse:**
- `components/rooms` (`useThread`, `RequestRow`, `ReplyInRoom`, `SeriesTogether`, `Groups`, `AsksForYou`)
- `messages.message_type` with `metadata`, for room events
- `households`, `clubs` and `club_picks`
- `watch_sessions`, `watch_session_votes` and `/api/tonight/*`
- `tonight/TonightRoom` and `ServicePicker`

**Build:**
- **Each room's header** gets Pass, Decide, Play and Log, plus "Between you".
- **Each room gets a pinned card** for what matters now: tonight's lock, a request, or a pass that's waiting.
- **Requests are answered inside the room.** "I was there" adds you to the stub through `viewing_companions.linked_viewing_id`.
- **A reply composer that quotes a take,** and notes locked past your episode.
- **Decide tonight as a duel:**
  - Setup: who, how long, mood and services.
  - Both of you swipe the same twelve titles, drawn from both Watch later lists and from passes, filtered by runtime and services.
  - The first yes you share wins.
  - "Lock it in" posts a tonight event to the room.
- **The club vote** shows voters as faces, never numbers.

**Database:** none expected. New `message_type` values cover the new events (`tonight_locked`, `nudge`, `game_result`).

**Cost:** a room is still one read when it opens. The partner's swipes are fetched only while the duel is open.

**Done when:** journeys 2, 6, 8 and "A take" pass end to end with two test accounts. Groups, asks and links have never been tested that way; this phase closes that gap.

## Phase 6 — Play

**Boards:** Play, PlayPhone, FramePlay, FrameResult, CastChain, WhoSaidIt. The year card (phase 3) and Decide (phase 5) join the hub.

**Build:**
- **Frame of the day and Cast chain** are written offline by a script (`scripts/puzzles/build.ts`) into a static JSON file, months at a time:
  - Frame of the day: the film, the five clues (still crops by TMDB URL, year and genres, a face, the tagline) and the wrong options.
  - Cast chain: the pair, each step's three choices, and the shortest route, found once from TMDB credits.
  - It's served from the CDN: no cron and no server work per play.
- **Results** show how your people did (only people you share a room with). A result can be sent to a room as a challenge or a nudge.
- **Who said it?** draws takes that your group can already read (by `takes.visibility`). Rounds are posted in the group room.
- **The Play tab appears.**

**Database:** **130**, `game_results`:
- columns: `user_id`, `game`, `puzzle_date`, `score`, `created_at`
- one row per person, game and day
- readable by people you share a room with (`is_my_person`)

**Rules, enforced:**
- An invariant test fails the build on streak or rank copy ("in a row", "streak", "rank", "#1") anywhere in Play.
- A score is shown only inside its own round and in a room event.

**Later:** an awards predictions ballot for your rooms, once nominations are announced.

## Phase 7 — You, first run, and the front door

**Boards:** Profile, ProfilePhone, List, SettingsPhone, SupporterPhone, Landing, SignUp, Welcome, PickFour, BringHistory, FindPeople.

**Reuse:**
- `profile/v2` (`ProfileV2`, `ProfileFavourites` first), `ProfileSets`, `ProfileLists`
- `ListDetail` with `user_list_items.note`
- the auto-saving settings sections and the supporter pledge
- `doors/FrontDoor`, the welcome flow with `ImportFlow`, `EditTasteInFour` and `rooms/Discover`

**Build:**
- **The profile,** in order: favourite four, watching now, a stub strip, Your 2026, the year card, sets, lists, takes, Later. Totals sit at the end. Plus "View as others".
- **The shared list:** each person's seen marks and "Decide from this list".
- **Settings:** the spoiler shield, your services and appearance.
- **First run:** three skippable steps.
- **The front door:** shown with real product fragments. It speaks to people who lost TV Time.

**Database:** none.

## Phase 8 — Clean up

- **Redirects** in `next.config.mjs`:
  - `/app/up-next` → Home's queue
  - `/app/tonight` → Decide
  - `/app/quick-add` → Log many
  - `/app/how` and `/app/links` → Home
  - season pages → the series page's season tab
  - `/app/profile/[id]/month/*` and `/year/*` → the stub book and Your 2026
  - `/tv-time` → Bring your history
  - `/app/review/[id]` → the take
- **Delete the old components and pages in the same change.**
- **Run `npm run design:audit`** on every route.
- **Update `PAGES.md`, the progress table in `EXECUTION.md`, and memory.**
- **The states board** (empty, offline, error, signed out) is part of every phase's checks, not saved for the end.

---

## Decisions for the owner

1. **Play takes Up next's place as a tab.** Up next folds into Home and You → Later. This is how the canvas is built; say if you'd rather keep a Next tab.
2. **Phone height budget.** The new title pages are longer than the 4–5 screen budget in `EXECUTION.md` §5. Either raise the budget for title pages, or fold more of each page behind its section links.
3. **Your 2026 by 23 December.** Building it alongside phases 1 and 2 means two things in flight at once. The alternative is to skip the recap this year.

## Not in this plan

- A desktop room for every friend. Desktop People opens one room beside the list.
- A separate sign-in screen. Sign-up covers both, as on the canvas.
- Notifications outside rooms.
- Any streak, badge, level, leaderboard or red dot, whatever the games become.
