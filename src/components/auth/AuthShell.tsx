import { CircleAlert, Info } from "lucide-react";
import InviteBanner from "@components/doors/InviteBanner";
import PosterWall from "@components/doors/PosterWall";

/**
 * The frame of every page about your account (board SignUp): the wall of
 * posters in the dark with the page's one line on it, then the form on paper.
 *
 * On a phone the wall is a short band across the top and the form fills the
 * rest, its button in a row at the foot of the screen (`AuthFoot`). On a wide
 * window the wall fills the window, the words stand on its dark side, and the
 * form is a sheet of paper on the other. The band and the paper are
 * neighbours, not parent and child, so each keeps its own palette.
 */
function Frame({ head, children }: { head: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col bg-page lg:justify-center">
      <header data-theme="dark" data-film-top className="relative isolate flex min-h-52 shrink-0 flex-col justify-end overflow-hidden bg-page text-ink-0 lg:absolute lg:inset-0 lg:justify-center">
        <PosterWall />
        <div aria-hidden className="absolute inset-0 -z-10">
          <div className="absolute inset-0 bg-linear-to-t from-page from-10% via-page/65 via-55% to-page/30 lg:hidden" />
          <div className="absolute inset-0 hidden bg-linear-to-r from-page/95 from-30% via-page/60 via-60% to-page/35 lg:block" />
          <div className="absolute inset-x-0 top-0 hidden h-32 bg-linear-to-b from-page/90 to-transparent lg:block" />
        </div>
        <div className="mx-auto w-full max-w-app px-gutter pb-4 pt-10 lg:pb-16 lg:pt-0">
          <div className="lg:w-1/2 lg:pr-16">{head}</div>
        </div>
      </header>

      <div className="relative mx-auto flex w-full max-w-app flex-1 flex-col px-gutter lg:flex-none lg:py-28">
        <div className="mx-auto flex w-full max-w-sheet flex-1 flex-col pt-5 lg:mx-0 lg:w-115 lg:flex-none lg:self-end lg:rounded-sheet lg:bg-page lg:p-8 lg:shadow-2xl">{children}</div>
      </div>
    </div>
  );
}

/**
 * One frame for sign up, sign in, a forgotten password and a new one: a
 * heading that says what the page is for, one line under it, and under those
 * whose invitation it is, when there is one.
 */
export default function AuthShell({
  title,
  lead,
  invite = false,
  children,
}: {
  title: React.ReactNode;
  lead?: React.ReactNode;
  /** Show whose invitation brought you here (sign up and sign in). */
  invite?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Frame
      head={
        <>
          <h1 className="text-4xl leading-10 text-ink-0 lg:text-6xl lg:leading-none">{title}</h1>
          {lead && <p className="mt-1.5 max-w-read text-pretty text-sm leading-relaxed text-ink-400 lg:mt-5 lg:text-lg">{lead}</p>}
        </>
      }
    >
      {invite && <InviteBanner />}
      {children}
    </Frame>
  );
}

/**
 * The foot of an account page: its one green button, and the way to the other
 * page under it. On a phone it stays at the bottom of the screen, over the
 * form if the form is longer than the screen; on a wide window it is simply
 * the end of the form.
 */
export function AuthFoot({ children, other }: { children: React.ReactNode; /** "Already on letsee? Sign in" */ other?: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 -mx-gutter mt-auto flex flex-col gap-1 border-t border-line bg-page px-gutter pb-3.5 pt-3 md:static md:mx-0 md:mt-2 md:border-0 md:px-0 md:pb-0">
      {children}
      {other && <p className="flex min-h-11 flex-wrap items-center justify-center gap-x-1 text-sm text-ink-400">{other}</p>}
    </div>
  );
}

/**
 * A form on its way, in the shape it arrives in: each field's label and box,
 * then the button and the line under it (`footer`) at the foot of the page.
 * Static (SYSTEM.md §8, Skeleton).
 */
export function AuthFormSkeleton({ fields = 2, footer = true }: { fields?: number; footer?: boolean }) {
  return (
    <div aria-hidden className="flex flex-1 flex-col gap-3.5">
      {Array.from({ length: fields }, (_, i) => (
        <div key={i}>
          <div className="mb-1.5 h-5 w-20 rounded-sm bg-hover" />
          <div className="h-12.5 rounded-control bg-hover" />
        </div>
      ))}
      <AuthFoot other={footer ? <span className="h-4 w-48 rounded-sm bg-hover" /> : undefined}>
        <div className="h-13 rounded-full bg-hover" />
      </AuthFoot>
    </div>
  );
}

/** An account page on its way: the wall, a heading and its line, and the form's shape. */
export function AuthShellSkeleton({ fields = 2, footer = true }: { fields?: number; footer?: boolean }) {
  return (
    <Frame
      head={
        <div role="status" aria-busy="true" aria-label="Loading">
          <div aria-hidden className="h-10 w-56 rounded-sm bg-hover lg:h-15 lg:w-96" />
          <div aria-hidden className="mt-2 h-4 w-64 rounded-sm bg-hover lg:mt-6" />
        </div>
      }
    >
      <AuthFormSkeleton fields={fields} footer={footer} />
    </Frame>
  );
}

/**
 * A sentence about what just happened: a problem, or news. On the plain card
 * surface with an icon, and the words do the work — a problem's are in the
 * danger colour (SYSTEM.md §1.5a), never a tinted wash.
 */
export function Notice({ tone, children }: { tone: "error" | "info"; children: React.ReactNode }) {
  return tone === "error" ? (
    <div role="alert" className="flex items-start gap-2.5 rounded-card border border-line-strong bg-raised px-4 py-3 text-sm text-danger">
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  ) : (
    <div role="status" className="flex items-start gap-2.5 rounded-card border border-line-strong bg-raised px-4 py-3 text-sm text-ink-200">
      <Info className="mt-0.5 size-4 shrink-0 text-ink-500" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** A field's name, above its box. */
export const authLabel = "mb-1.5 block text-sm font-semibold text-ink-0";

export const authInput =
  "h-12.5 w-full rounded-control bg-raised px-3.5 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-500 transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-60";

/** The page's one action. Busy (`aria-busy`), it keeps its full colour: it is working, not unavailable. */
export const authPrimary =
  "btn-primary h-13 w-full text-base disabled:cursor-not-allowed disabled:bg-active disabled:text-ink-400 aria-busy:cursor-progress aria-busy:bg-action aria-busy:text-on-action";

export const authSecondary =
  "inline-flex min-h-13 w-full items-center justify-center rounded-full px-5 text-base font-medium text-ink-0 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus";

export const authLink = "inline-flex min-h-11 items-center px-1 font-semibold text-accent transition-colors hover:text-accent-soft hover:underline hover:underline-offset-4";
