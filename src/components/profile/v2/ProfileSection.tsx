/**
 * One profile section's head, as on the Profile board: the title in the
 * serif, one quiet line beside it saying what the section is, and the
 * section's own way on at the right ("All you're watching", "New list").
 *
 * The owner: "you cannot understand what is favourite, what is the list of
 * favourites, what is taste of four and what is other things." Each section
 * stands on its own under this head, so a visitor can tell them apart at a
 * glance and an owner can see where to change each one.
 */
export default function ProfileSection({
  id,
  title,
  count,
  description,
  action,
  bare = false,
  children,
}: {
  id: string;
  /** Inside a fold that already says its name: the title is for screen readers only. */
  bare?: boolean;
  title: React.ReactNode;
  count?: number | null;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="flex scroll-mt-20 flex-col gap-4 sm:gap-5">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id={`${id}-title`} className={bare ? "sr-only" : "flex items-baseline gap-2.5 text-2xl leading-tight text-ink-0 sm:text-3xl"}>
          {title}
          {count != null && count > 0 && <span className="font-sans text-base font-normal tabular-nums text-ink-500">{count.toLocaleString("en-GB")}</span>}
        </h2>
        {description && <p className="min-w-0 max-w-read text-sm leading-relaxed text-ink-500 max-sm:order-last max-sm:basis-full">{description}</p>}
        {action && <div className="ml-auto shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}

/** A card's own way on, at its foot ("See the whole set →"): part of a card that is already one link. */
export const cardLink = "inline-flex items-center gap-1.5 text-sm font-medium text-accent";

/** The owner's quiet action button beside a section's title. */
export const sectionAction =
  "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-raised px-4 text-sm font-medium text-ink-0 ring-1 ring-inset ring-line-strong transition-colors hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus";

/** A section's way on, as a link in the accent: "All you're watching →". */
export const sectionLink =
  "inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";
