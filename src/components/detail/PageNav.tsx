/**
 * On this page (Main, Series boards): the sections as one row of links under
 * the hero, so a long title page is four taps from anywhere. Plain anchors —
 * no script — and a trailing slot for the series page's shield switch.
 */
export default function PageNav({ links, trailing }: { links: { id: string; label: string }[]; trailing?: React.ReactNode }) {
  if (links.length === 0 && !trailing) return null;
  return (
    <nav aria-label="On this page" className="border-b border-line bg-page">
      <div className="mx-auto flex max-w-app items-center gap-1 px-4 sm:px-6 lg:px-8">
        <div className="no-scrollbar -ml-3 flex min-w-0 flex-1 gap-1 overflow-x-auto">
          {links.map((l) => (
            <a
              key={l.id}
              href={`#${l.id}`}
              className="inline-flex h-11 shrink-0 items-center rounded-full px-3 text-sm text-ink-300 transition-colors hover:bg-hover hover:text-ink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {l.label}
            </a>
          ))}
        </div>
        {trailing}
      </div>
    </nav>
  );
}
