"use client";

import { ArrowUp, Gamepad2, LoaderCircle, NotebookPen, Quote as QuoteIcon, Send, Shuffle, Tv, X } from "lucide-react";
import Link from "@components/ui/AppLink";
import { episodeLabel } from "@/lib/logging/episodes";
import type { EpisodeRef } from "@/lib/people/reactions";
import type { Quote } from "@/lib/rooms/events";

/**
 * The bottom of a room (board RoomPhone's composer): the four things you can
 * start from here — Pass a film, Decide tonight, Play, Log one together —
 * then the line you're writing, with what it answers above it: a take you're
 * replying to, or the episode your note is about (closed for them until
 * they've watched it).
 */
export default function Composer({
  name,
  draft,
  onDraft,
  onSubmit,
  sending,
  quote,
  onDropQuote,
  about,
  onDropAbout,
  inputRef,
  onPass,
  onLog,
  decideHref,
  sticky = true,
}: {
  name: string;
  draft: string;
  onDraft: (v: string) => void;
  onSubmit: () => void;
  sending: boolean;
  quote: Quote | null;
  onDropQuote: () => void;
  about: EpisodeRef | null;
  onDropAbout: () => void;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  onPass: () => void;
  onLog: () => void;
  decideHref: string;
  sticky?: boolean;
}) {
  const chip = "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium text-ink-200 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover hover:text-ink-0";
  return (
    <div className={`${sticky ? "room-composer sticky bottom-0" : ""} -mx-4 border-t border-line bg-page px-4 pt-2`}>
      <nav aria-label={`Things to do with ${name}`} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
        <button type="button" onClick={onPass} className={chip}>
          <Send className="size-4" aria-hidden />
          Pass a film
        </button>
        <Link href={decideHref} className={chip}>
          <Shuffle className="size-4" aria-hidden />
          Decide tonight
        </Link>
        <Link href="/app/play" className={chip}>
          <Gamepad2 className="size-4" aria-hidden />
          Play
        </Link>
        <button type="button" onClick={onLog} className={chip}>
          <NotebookPen className="size-4" aria-hidden />
          Log one together
        </button>
      </nav>

      {quote && (
        <div className="mb-2 flex items-start gap-2 rounded-card bg-raised px-3 py-2 text-xs text-ink-400 ring-1 ring-inset ring-line-strong">
          <QuoteIcon className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="font-medium text-ink-0">
              Replying to {quote.author}&apos;s take{quote.title ? ` on ${quote.title}` : ""}
            </span>{" "}
            <span className="font-display text-sm italic">&ldquo;{quote.text}&rdquo;</span>
            {quote.href && (
              <>
                {" "}
                <Link href={quote.href} className="underline decoration-line-input underline-offset-4 hover:text-ink-0">
                  Full take
                </Link>
              </>
            )}
          </span>
          <button type="button" onClick={onDropQuote} aria-label="Don't quote it" className="-mr-1 flex size-8 shrink-0 items-center justify-center rounded-full text-ink-500 hover:bg-hover hover:text-ink-0">
            <X className="size-3.5" aria-hidden />
          </button>
        </div>
      )}
      {about && (
        <div className="mb-2 flex items-center gap-2 rounded-card bg-raised px-3 py-2 text-xs text-ink-400 ring-1 ring-inset ring-line-strong">
          <Tv className="size-3.5 shrink-0 text-accent" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="font-medium text-ink-0">
              About {about.show_name} {episodeLabel(about)}
            </span>{" "}
            · it stays closed for {name} until they&apos;ve watched it
          </span>
          <button type="button" onClick={onDropAbout} aria-label="Not about an episode" className="-mr-1 flex size-8 shrink-0 items-center justify-center rounded-full text-ink-500 hover:bg-hover hover:text-ink-0">
            <X className="size-3.5" aria-hidden />
          </button>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="flex items-end gap-2 pb-3"
      >
        <label htmlFor="room-draft" className="sr-only">
          {about ? `Your note on ${about.show_name} ${episodeLabel(about)}` : quote ? `Reply to ${quote.author}` : `Message ${name}`}
        </label>
        <textarea
          id="room-draft"
          ref={inputRef}
          rows={1}
          maxLength={2000}
          value={draft}
          onChange={(e) => onDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              onSubmit();
            }
          }}
          placeholder={about ? `Your note on ${episodeLabel(about)}` : quote ? `Reply to ${quote.author}` : `Message ${name}`}
          className="max-h-32 min-h-11 flex-1 resize-none rounded-card bg-raised px-4 py-2.5 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          aria-label="Send"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-action text-on-action transition-colors hover:bg-action-hover disabled:opacity-40"
        >
          {sending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <ArrowUp className="size-5" aria-hidden />}
        </button>
      </form>
    </div>
  );
}
