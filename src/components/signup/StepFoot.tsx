/** The green button at the foot of a step. Off, it goes quiet and says what's left; busy, it keeps its colour. */
export const footButton =
  "btn-primary h-13 w-full text-base disabled:cursor-not-allowed disabled:bg-active disabled:text-ink-400 aria-busy:cursor-progress aria-busy:bg-action aria-busy:text-on-action";

/**
 * The foot of a first-run step (boards Welcome, PickFour, BringHistory,
 * FindPeople): the one green button, always in reach at the bottom of the
 * screen while the step scrolls under it, with a line over it or a quiet way
 * past under it.
 */
export default function StepFoot({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 mt-auto flex flex-col gap-1.5 border-t border-line bg-page px-4 pt-2.5" style={{ paddingBottom: "max(0.875rem, env(safe-area-inset-bottom, 0px))" }}>
      {children}
    </div>
  );
}
