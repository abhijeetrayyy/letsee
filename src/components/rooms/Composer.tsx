"use client";

import { ArrowUp, Dices, GalleryVerticalEnd, LoaderCircle, PencilLine, Quote as QuoteIcon, Send, Tv, X } from "lucide-react";
import Link from "@components/ui/AppLink";
import { episodeLabel } from "@/lib/logging/episodes";
import type { EpisodeRef } from "@/lib/people/reactions";
import type { Quote } from "@/lib/rooms/events";

/**
 * The foot of a room (boards People, RoomPhone, GroupRoomPhone): the few
 * things you can start from here as pills, then the line you're writing and a
 * black disc to send it, with what it answers above it — a take you're
 * replying to, or the episode your note is about.
 *
 * `RoomFoot` is the bar and its field, for a room of two or of a few;
 * the default export is the room of two's.
 */
export const footChip =
  "inline-flex h-11 shrink-0 items-center gap-1.75 rounded-full border border-line bg-page px-3.5 text-sm font-medium text-ink-0 transition-colors hover:bg-hover lg:h-10 lg:border-transparent";

export function RoomFoot({
  label,
  placeholder,
  draft,
  onDraft,
  onSubmit,
  sending,
  inputRef,
  chips,
  above,
}: {
  label: string;
  placeholder: string;
  draft: string;
  onDraft: (v: string) => void;
  onSubmit: () => void;
  sending: boolean;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  chips: React.ReactNode;
  above?: React.ReactNode;
}) {
  return (
    <div className="room-composer sticky bottom-0 z-20 border-t border-line bg-raised px-3 pt-2.5 md:px-8 lg:static lg:px-8 lg:pt-4 xl:px-20">
      <div className="flex flex-col gap-2 lg:gap-2.5 lg:pb-2">
        <nav aria-label="Start something here" className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 md:-mx-8 md:px-8 lg:mx-0 lg:px-0 xl:flex-wrap">
          {chips}
        </nav>
        {above}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
          className="flex items-end gap-2 lg:gap-2.5"
        >
          <label htmlFor="room-draft" className="sr-only">
            {label}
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
            placeholder={placeholder}
            className="field-sizing-content max-h-32 min-h-11.5 min-w-0 flex-1 resize-none rounded-3xl bg-raised px-4 py-3 text-base leading-snug text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus lg:min-h-12.5 lg:px-5 lg:py-3.5"
          />
          <button
            type="submit"
            disabled={!draft.trim() || sending}
            aria-label="Send"
            className="grid size-11.5 shrink-0 place-items-center rounded-full bg-inverse text-ink-900 transition-colors hover:bg-inverse-2 disabled:cursor-default disabled:hover:bg-inverse lg:size-12.5"
          >
            {sending ? <LoaderCircle className="size-4.5 animate-spin" aria-hidden /> : <ArrowUp className="size-5" aria-hidden />}
          </button>
        </form>
      </div>
    </div>
  );
}

/** What the line answers, over the field, with a way to drop it. */
export function Answering({ icon: Icon, onDrop, dropLabel, children }: { icon: typeof Tv; onDrop: () => void; dropLabel: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-card bg-page px-3 py-1 text-sm text-ink-400">
      <Icon className="mt-2 size-4 shrink-0 text-accent" aria-hidden />
      <p className="min-w-0 flex-1 py-1.5 leading-snug">{children}</p>
      <button type="button" onClick={onDrop} aria-label={dropLabel} className="-mr-2 grid size-9 shrink-0 place-items-center rounded-full text-ink-500 transition-colors hover:bg-hover hover:text-ink-0">
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}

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
}) {
  return (
    <RoomFoot
      label={about ? `Your note on ${about.show_name} ${episodeLabel(about)}` : quote ? `Reply to ${quote.author}` : `Message ${name}`}
      placeholder={about ? `Your note on ${episodeLabel(about)}` : quote ? `Reply to ${quote.author}` : `Message ${name}`}
      draft={draft}
      onDraft={onDraft}
      onSubmit={onSubmit}
      sending={sending}
      inputRef={inputRef}
      chips={
        <>
          <button type="button" onClick={onPass} className={footChip}>
            <Send className="size-4" aria-hidden />
            Pass a film
          </button>
          <Link href={decideHref} className={footChip}>
            <GalleryVerticalEnd className="size-4" aria-hidden />
            Decide tonight
          </Link>
          <Link href="/app/play" className={footChip}>
            <Dices className="size-4" aria-hidden />
            <span className="lg:hidden">Play</span>
            <span className="hidden lg:inline">Challenge to a game</span>
          </Link>
          <button type="button" onClick={onLog} className={footChip}>
            <PencilLine className="size-4" aria-hidden />
            <span className="lg:hidden">Log one together</span>
            <span className="hidden lg:inline">Log one you watched together</span>
          </button>
        </>
      }
      above={
        quote ? (
          <Answering icon={QuoteIcon} onDrop={onDropQuote} dropLabel="Don't quote it">
            <span className="font-medium text-ink-0">
              Replying to {quote.author}&apos;s take{quote.title ? ` on ${quote.title}` : ""}
            </span>{" "}
            <span className="font-display italic">&ldquo;{quote.text}&rdquo;</span>
            {quote.href && (
              <>
                {" "}
                <Link href={quote.href} className="underline decoration-line-input underline-offset-4 hover:text-ink-0">
                  Full take
                </Link>
              </>
            )}
          </Answering>
        ) : about ? (
          <Answering icon={Tv} onDrop={onDropAbout} dropLabel="Not about an episode">
            <span className="font-medium text-ink-0">
              About {about.show_name} {episodeLabel(about)}
            </span>{" "}
            · it stays closed for {name} until they&apos;ve watched it
          </Answering>
        ) : null
      }
    />
  );
}
