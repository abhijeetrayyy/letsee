import TonightClient from "./TonightClient";

export const metadata = {
  title: "Decide tonight",
  alternates: { canonical: "/app/tonight" },
  description: "Who's in, how long you've got, a mood. You both swipe the same twelve.",
  robots: { index: false, follow: false },
};

/**
 * Decide tonight, the setup (board DecideSetup; docs/design/BUILD_PLAN.md
 * phase 5): who's in, how long, a mood, where — then everyone swipes the
 * same twelve at `/app/tonight/[id]`.
 *
 * Static. Your people, services and region are read in the browser under
 * your own row-level security, and a link can say who's in already
 * (`?with=priya,sam`, from a room, Home or Play; `?club=slug` from a group).
 */
export default function TonightPage() {
  return (
    <div className="mx-auto flex w-full max-w-read flex-col gap-8 px-4 pb-16 pt-6 sm:pt-10">
      <header>
        <h1 className="text-3xl text-ink-0 sm:text-4xl">Decide tonight</h1>
        <p className="mt-1 text-base text-ink-400">You both swipe on the same twelve; the first yes you share wins.</p>
      </header>
      <TonightClient />
    </div>
  );
}
