"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, Dices, House, Pencil, Plus, Search, Users } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import Mark from "@components/ds/Mark";
import { AccountMenu, AccountSheetButton } from "@components/ds/AccountMenu";
import LogItSheet from "@components/ds/LogItSheet";
import QuickSearch, { openQuickSearch } from "@components/search/QuickSearch";
import { useAuth, type AuthUser } from "@/app/contextAPI/AuthProvider";
import { useUnreadCounts } from "@/hooks/useUnreadCounts";
import { activeTab, hidesTabBar, tabs, type TabKey } from "@components/ds/tabs";
import { useClaimPendingPass } from "@components/doors/useClaimPendingPass";
import { usePendingNavigation } from "@/lib/nav/pendingNavigation";

/** Log it, opened from anywhere — a card's "Seen it? Log it", a link: the shell holds the one sheet. */
const OPEN_LOG = "letsee:open-log";

export function openLogIt(mode: "one" | "many" = "one") {
  window.dispatchEvent(new CustomEvent(OPEN_LOG, { detail: mode }));
}

/**
 * The shell under `ui=v2` (docs/design/PAGES.md §0, SYSTEM.md §8 Shell).
 *
 * Five places, labelled, on every page: a tab bar on phones and text links in
 * the desktop bar. Log it is an action, not a place, so it is a button and not
 * a tab: the green button above the tab bar on phones (board HomePhone), and
 * "Add watched" in the desktop bar. There are no counts anywhere — People
 * carries one white dot when something in a room is new, because a number
 * turns people into a backlog.
 *
 * The one Log it sheet lives here. It opens from either button, from
 * `openLogIt()`, from `?log=1` or `?log=many` in the address (where the old
 * Quick add page now lands), and from any link to `/app/quick-add` — on Home
 * that redirect would come back to the same path, so the tap is caught here.
 */
export function ShellBars() {
  const { status, user } = useAuth();
  useClaimPendingPass(status === "ok");
  const pathname = usePathname() ?? "/";
  const signedIn = status === "ok" && !!user;
  const username = user?.username ?? null;
  // A tapped tab is marked at once, not when its page arrives (lib/nav/pendingNavigation).
  const going = usePendingNavigation(pathname);
  const current = activeTab(going?.path ?? pathname, username);
  const somethingNew = useSomethingNew(signedIn ? user?.id : null);

  const [log, setLog] = useState<"one" | "many" | null>(null);
  // Stable: Sheet's effect depends on onClose, and re-running it moves focus
  // to the panel — out of the search field — whenever the bars re-render.
  const closeLog = useCallback(() => setLog(null), []);
  const openLog = useCallback(() => setLog("one"), []);
  // A title opened from the sheet is a new page; the sheet shouldn't follow.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- closing on navigation is the point
  useEffect(() => setLog(null), [pathname]);
  useEffect(() => {
    const open = (e: Event) => setLog((e as CustomEvent).detail === "many" ? "many" : "one");
    window.addEventListener(OPEN_LOG, open);
    return () => window.removeEventListener(OPEN_LOG, open);
  }, []);
  useEffect(() => {
    if (!signedIn) return;
    const url = new URL(window.location.href);
    const asked = url.searchParams.get("log");
    if (asked === null) return;
    url.searchParams.delete("log");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only readable after mount
    setLog(asked === "many" ? "many" : "one");
  }, [pathname, signedIn]);
  useEffect(() => {
    if (!signedIn) return;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname.replace(/\/+$/, "") !== "/app/quick-add") return;
      e.preventDefault();
      e.stopPropagation();
      setLog("many");
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [signedIn]);
  const tabBar = signedIn && !hidesTabBar(pathname);
  useBarOverFilm(pathname);

  return (
    <>
      {/* First Tab stop on every page: past the bars to the page itself (the root layout's <main id="content">). */}
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-60 focus:rounded-full focus:bg-overlay focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-ink-0 focus:shadow-lg focus:ring-1 focus:ring-line-strong"
      >
        Skip to content
      </a>
      <QuickSearch />
      <PhoneTopBar status={status} user={user} current={current} />
      <DesktopBar status={status} user={user} current={current} somethingNew={somethingNew} onLog={openLog} />
      {tabBar && <TabBar username={username} avatar={user?.avatar_url ?? null} current={current} somethingNew={somethingNew} />}
      {tabBar && <LogFab onLog={openLog} />}
      {signedIn && <LogItSheet open={log !== null} onClose={closeLog} mode={log ?? "one"} />}
    </>
  );
}

/**
 * The bar lies on the film (Main, Series, Profile, Play boards): a page whose
 * first thing is a dark band marks it `data-film-top`, and globals.css makes
 * the bars clear and light-on-dark over it with no script, so the first paint
 * is already right. This only tells the bars when the reader has moved: a dark
 * ground once anything scrolls beneath, the paper one after the band has gone.
 */
function useBarOverFilm(pathname: string) {
  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const band = document.querySelector("[data-film-top]");
      const past = !!band && band.getBoundingClientRect().bottom < 72;
      for (const bar of document.querySelectorAll("[data-shell-bar], [data-shell-tabs], [data-shell-log]")) {
        bar.toggleAttribute("data-past-film", past);
        bar.toggleAttribute("data-moved", window.scrollY > 8);
      }
    };
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    soon();
    window.addEventListener("scroll", soon, { passive: true });
    window.addEventListener("resize", soon);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", soon);
      window.removeEventListener("resize", soon);
    };
  }, [pathname]);
}

/**
 * The green Log button on phones (board HomePhone): bottom right, just above
 * the tab bar, on every page that has one. It replaced the top bar's Add.
 */
function LogFab({ onLog }: { onLog: () => void }) {
  return (
    <button
      type="button"
      data-shell-log
      onClick={onLog}
      aria-label="Log it"
      aria-haspopup="dialog"
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] right-4 z-40 flex size-14 items-center justify-center rounded-full bg-action text-on-action shadow-lg transition-colors hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-page active:bg-action-press md:hidden"
    >
      <Pencil className="size-5.5" aria-hidden />
    </button>
  );
}

function useSomethingNew(userId: string | null | undefined): boolean {
  const { total } = useUnreadCounts(userId);
  return total > 0;
}

function TabBar({
  username,
  avatar,
  current,
  somethingNew,
}: {
  username: string | null;
  avatar: string | null;
  current: TabKey | null;
  somethingNew: boolean;
}) {
  return (
    <nav aria-label="Main" data-shell-tabs className="tab-bar bar-glass fixed inset-x-0 bottom-0 z-40 border-t border-line md:hidden">
      <ul className="mx-auto grid h-14 max-w-sheet grid-cols-5">
        {tabs(username).map((tab) => {
          const on = current === tab.key;
          return (
            <li key={tab.key}>
              <Link
                href={tab.href}
                // Find is a page now (search plus browsing by mood, cinemas,
                // what's back): the tab goes there. Quick search over the
                // page stays on the top bar's search button and on "/".
                aria-current={on ? "page" : undefined}
                aria-label={tab.key === "people" && somethingNew ? "People, something new" : undefined}
                className={`flex h-full flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ${
                  on ? "text-ink-0" : "text-ink-500 active:text-ink-0"
                }`}
              >
                <TabIcon tab={tab.key} on={on} avatar={avatar} name={username} somethingNew={somethingNew} />
                <span>{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function TabIcon({
  tab,
  on,
  avatar,
  name,
  somethingNew,
}: {
  tab: TabKey;
  on: boolean;
  avatar: string | null;
  name: string | null;
  somethingNew: boolean;
}) {
  const stroke = on ? 2.25 : 1.75;
  const icon = "size-5.5";
  switch (tab) {
    case "home":
      return <House className={icon} strokeWidth={stroke} aria-hidden />;
    case "search":
      return <Search className={icon} strokeWidth={stroke} aria-hidden />;
    case "play":
      return <Dices className={icon} strokeWidth={stroke} aria-hidden />;
    case "people":
      return (
        <span className="relative">
          <Users className={icon} strokeWidth={stroke} aria-hidden />
          {somethingNew && <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-ink-0 ring-2 ring-page" aria-hidden />}
        </span>
      );
    case "you":
      return (
        <span className={`rounded-full ${on ? "ring-2 ring-ink-0 ring-offset-2 ring-offset-page" : ""}`}>
          <Avatar src={avatar} name={name ?? "You"} size={22} />
        </span>
      );
  }
}

/** "Add watched" in the desktop bar: opens Log it (ds/LogItSheet), which the shell holds. "Log" alone meant nothing to people (owner, 5 Oct 2026). */
function LogButton({ onLog }: { onLog: () => void }) {
  return (
    <button
      type="button"
      onClick={onLog}
      aria-haspopup="dialog"
      className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-action px-4.5 text-sm font-semibold text-on-action transition-colors hover:bg-action-hover"
    >
      <Plus className="size-4" aria-hidden />
      Add watched
    </button>
  );
}

function PhoneTopBar({ status, user, current }: { status: string; user: AuthUser | null; current: TabKey | null }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const ownProfile = current === "you" && /^\/app\/profile\/[^/]+$/.test(pathname.replace(/\/+$/, ""));

  let action: React.ReactNode = null;
  if (status === "anon" && !ACCOUNT_PAGE.test(pathname)) {
    action = (
      <div className="flex items-center gap-1">
        <button type="button" onClick={openQuickSearch} aria-label="Search" aria-haspopup="dialog" className="flex size-10 items-center justify-center rounded-full text-ink-300 hover:bg-hover hover:text-ink-0">
          <Search className="size-5" aria-hidden />
        </button>
        <Link href={`/login?next=${encodeURIComponent(pathname)}`} className={`inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold ${pathname === "/" ? "text-ink-0 ring-1 ring-inset ring-line-input hover:bg-hover" : "bg-action text-on-action hover:bg-action-hover"}`}>
          Sign in
        </Link>
      </div>
    );
  } else if (status === "needs_profile" && !pathname.startsWith("/app/welcome")) {
    // Not on welcome itself, where it linked to the page you were on.
    action = (
      <div className="flex items-center gap-1">
        <Link href="/app/welcome" className="inline-flex h-9 items-center rounded-full bg-action px-4 text-sm font-semibold text-on-action hover:bg-action-hover">
          Finish your profile
        </Link>
        <AccountSheetButton user={user} />
      </div>
    );
  } else if (status === "ok") {
    // Log it is the green button above the tab bar on phones (LogFab).
    if (ownProfile) action = <AccountSheetButton user={user} />;
  }

  // Signed in, a page inside a tab leads back; a tab's own page says where you
  // are itself, so only Home carries the name (HomePhone, FilmPhone boards).
  // Signed out, the name stays: it may be the first thing someone sees of us.
  const path = pathname.replace(/\/+$/, "") || "/";
  const root = /^\/app(\/(search|play|people(\/(rooms|activity))?|welcome))?$/.test(path) || ownProfile;
  const back = status === "ok" && !root;
  const bare = status === "ok" && root && path !== "/app" && !ownProfile;

  return (
    <header data-shell-bar data-bare={bare || undefined} className="bar-glass sticky top-0 z-40 h-14 border-b border-line md:hidden data-bare:hidden">
      <div className="flex h-full items-center justify-between gap-3 px-3">
        {back ? (
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? router.back() : router.push("/app"))}
            aria-label="Back"
            className="bar-disc grid size-11 shrink-0 place-items-center rounded-full text-ink-0 transition-colors hover:bg-hover"
          >
            <ChevronLeft className="size-5" aria-hidden />
          </button>
        ) : ownProfile ? (
          <span className="pl-1 font-display text-2xl text-ink-0">You</span>
        ) : (
          <Link href="/app" aria-label="letsee, home" className="pl-1">
            <Mark />
          </Link>
        )}
        {/* A page puts its own one or two controls here (ds/PhoneBar). */}
        <div className="ml-auto flex min-w-0 items-center gap-1">
          <div id="phone-bar-slot" className="flex min-w-0 items-center gap-1" />
          {action}
        </div>
      </div>
    </header>
  );
}

/** Signing in, up or back: the page's own green button is the one thing to press, so the bar offers none. */
const ACCOUNT_PAGE = /^\/(signup|login|forgot-password|update-password)\/?$/;

/** The front door's own sections (Landing board), beside the name while you're reading it. */
const FRONT = [["#diary", "Your diary"], ["#people", "Your people"], ["#play", "Play"], ["#history", "Bring your history"]] as const;

function DesktopBar({
  status,
  user,
  current,
  somethingNew,
  onLog,
}: {
  status: string;
  user: AuthUser | null;
  current: TabKey | null;
  somethingNew: boolean;
  onLog: () => void;
}) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const signedIn = status === "ok" && !!user;
  const frontDoor = pathname === "/";

  // "/" opens search from anywhere, over the page, unless you are already typing somewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      e.preventDefault();
      openQuickSearch();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const link = (on: boolean) =>
    `relative inline-flex h-shell-bar items-center text-sm transition-colors ${on ? "font-semibold text-ink-0" : "text-ink-400 hover:text-ink-0"}`;

  return (
    <header data-shell-bar className="sticky top-0 z-50 hidden h-shell-bar border-b border-line bg-page md:block">
      <div className="mx-auto flex h-full max-w-app items-center gap-7 px-gutter">
        <Link href="/app" aria-label="letsee, home" className="shrink-0">
          <Mark />
        </Link>

        {signedIn && (
          <nav aria-label="Main">
            <ul className="flex items-center gap-6">
              {tabs(user?.username ?? null).map((tab) => {
                const on = current === tab.key;
                return (
                  <li key={tab.key}>
                    <Link href={tab.href} aria-current={on ? "page" : undefined} className={link(on)}>
                      {tab.label}
                      {tab.key === "people" && somethingNew && (
                        <>
                          <span className="ml-1.5 size-1.5 rounded-full bg-ink-0" aria-hidden />
                          <span className="sr-only">, something new</span>
                        </>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}

        {status === "anon" && frontDoor && (
          <nav aria-label="On this page">
            <ul className="flex items-center gap-5.5 text-sm text-ink-400">
              {FRONT.map(([href, label]) => (
                <li key={href}>
                  <a href={href} className="inline-flex h-shell-bar items-center hover:text-ink-0">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-3">
          {current !== "search" && !frontDoor && !ACCOUNT_PAGE.test(pathname) && (
            <button
              type="button"
              onClick={openQuickSearch}
              aria-haspopup="dialog"
              className="flex h-10 w-44 min-w-0 items-center gap-2 rounded-full bg-raised px-4 text-left text-sm text-ink-500 ring-1 ring-inset ring-line-input transition-colors hover:text-ink-300 lg:w-64"
            >
              <Search className="size-4" aria-hidden />
              <span className="flex-1 truncate">Films, series, people</span>
              <kbd className="font-mono text-xs text-ink-600">/</kbd>
            </button>
          )}
          {status === "anon" && frontDoor && (
            <Link href="/login" className="inline-flex h-10 shrink-0 items-center rounded-full px-4.5 text-sm font-semibold text-ink-0 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover">
              Sign in
            </Link>
          )}
          {status === "anon" && !frontDoor && !ACCOUNT_PAGE.test(pathname) && (
            <>
              <Link href={`/login?next=${encodeURIComponent(pathname)}`} className="shrink-0 text-sm font-medium text-ink-300 hover:text-ink-0">
                Log in
              </Link>
              <Link href="/signup" className="inline-flex h-9 shrink-0 items-center rounded-full bg-action px-4 text-sm font-semibold text-on-action hover:bg-action-hover">
                Sign up
              </Link>
            </>
          )}
          {status === "needs_profile" && !pathname.startsWith("/app/welcome") && (
            <>
              <Link href="/app/welcome" className="inline-flex h-9 shrink-0 items-center rounded-full bg-action px-4 text-sm font-semibold text-on-action hover:bg-action-hover">
                Finish your profile
              </Link>
              <AccountMenu user={user} />
            </>
          )}
          {signedIn && (
            <>
              <LogButton onLog={onLog} />
              <AccountMenu user={user} />
            </>
          )}
        </div>
      </div>
    </header>
  );
}
