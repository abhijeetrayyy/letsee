/**
 * The People panel (board People, 1440): one white rounded card the height of
 * the window, the list of rooms down its left and the open room filling the
 * rest, each scrolling on its own. On a phone there is no panel: the page is
 * the room, or the list.
 *
 * `aside` is always given its column here so nothing moves when it arrives;
 * the caller mounts what goes in it only when it will be seen (useWide).
 */
export default function PeoplePanel({ aside, asideLabel = "Your rooms", children, label }: { aside: React.ReactNode; asideLabel?: string; children: React.ReactNode; label: string }) {
  return (
    <div className="lg:mx-auto lg:w-full lg:max-w-app lg:px-gutter lg:pb-6 lg:pt-8">
      <div className="lg:flex lg:h-[calc(100dvh-var(--spacing-shell-bar)-3.5rem)] lg:min-h-150 lg:overflow-hidden lg:rounded-card lg:border lg:border-line lg:bg-raised">
        <aside aria-label={asideLabel} className="hidden shrink-0 overflow-y-auto overscroll-contain border-r border-line lg:block lg:w-85">
          {aside}
        </aside>
        <section aria-label={label} className="min-w-0 lg:flex lg:flex-1 lg:flex-col lg:overflow-hidden">
          {children}
        </section>
      </div>
    </div>
  );
}
