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
    <div className="mx-auto w-full max-w-app px-4 pt-3 md:px-gutter md:pt-10">
      <header className="mb-7 md:mb-9">
        <h1 className="text-4xl leading-tight text-ink-0 md:text-5xl">Decide tonight</h1>
        <p className="mt-1.5 text-base text-ink-300 text-pretty">You both swipe on the same twelve; the first yes you share wins.</p>
      </header>
      <TonightClient />
    </div>
  );
}
