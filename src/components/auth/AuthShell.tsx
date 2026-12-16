import Link from "next/link";
import { CircleAlert, Info } from "lucide-react";
import Mark from "@components/ds/Mark";
import InviteBanner from "@components/doors/InviteBanner";

/** The frame itself: the mark home, then the page, one column at the reading width. */
function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-page px-4 py-10">
      <div className="w-full max-w-read">
        <Link href="/" aria-label="letsee home" className="mb-10 inline-flex">
          <Mark withName={false} size="lg" />
        </Link>
        {children}
      </div>
    </div>
  );
}

/**
 * One frame for every page about your account: sign up, sign in, a forgotten
 * password, a new one. The mark home, whose invitation it is when there is
 * one, a heading that says what this page is for, and one line under it.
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
    <Frame>
      {invite && <InviteBanner />}
      <h1 className="text-4xl leading-tight text-ink-0">{title}</h1>
      {lead && <p className="mt-2 text-base leading-relaxed text-ink-400">{lead}</p>}
      <div className="mt-7">{children}</div>
    </Frame>
  );
}

/**
 * A form on its way, in the shape it arrives in: each field's label and box,
 * the button, and the line under it when the form has one ("New to letsee?").
 * Static (SYSTEM.md §8, Skeleton).
 */
export function AuthFormSkeleton({ fields = 2, footer = true }: { fields?: number; footer?: boolean }) {
  return (
    <div aria-hidden className="flex flex-col gap-5">
      {Array.from({ length: fields }, (_, i) => (
        <div key={i}>
          <div className="mb-2 h-4 w-20 rounded-sm bg-hover" />
          <div className="h-12 rounded-control bg-hover" />
        </div>
      ))}
      <div className="h-12 rounded-full bg-hover" />
      {footer && (
        <div className="mt-3 border-t border-line pt-6">
          <div className="mx-auto h-4 w-56 max-w-full rounded-sm bg-hover" />
        </div>
      )}
    </div>
  );
}

/** An account page on its way: the frame, a heading and its line, and the form's shape. */
export function AuthShellSkeleton({ fields = 2, footer = true }: { fields?: number; footer?: boolean }) {
  return (
    <Frame>
      <div role="status" aria-busy="true" aria-label="Loading">
        <div aria-hidden className="h-10 w-2/3 rounded-sm bg-hover" />
        <div aria-hidden className="mt-3.5 h-4 w-full rounded-sm bg-hover" />
        <div aria-hidden className="mt-2.5 h-4 w-1/2 rounded-sm bg-hover" />
        <div className="mt-8">
          <AuthFormSkeleton fields={fields} footer={footer} />
        </div>
      </div>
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

export const authInput =
  "min-h-12 w-full rounded-control bg-raised px-4 py-3 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-500 transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-60";

/** The page's one action. Busy (`aria-busy`), it keeps its full colour: it is working, not unavailable. */
export const authPrimary =
  "btn-primary min-h-12 w-full justify-center py-3.5 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:transform-none aria-busy:cursor-progress aria-busy:opacity-100";

export const authSecondary =
  "inline-flex min-h-11 w-full items-center justify-center rounded-full px-5 py-3 text-sm font-semibold text-ink-0 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus";

export const authLink = "font-medium text-accent underline decoration-line-input underline-offset-4 transition-colors hover:text-accent-soft";
