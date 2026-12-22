import { Suspense } from "react";
import BringHistory from "@components/import/BringHistory";

export const metadata = {
  // No index: it is a signed-in tool, so a crawler only ever sees a form it cannot use.
  robots: { index: false, follow: false },
  title: "Bring your history",
  description: "Import from Letterboxd, TV Time, IMDb, Trakt, Simkl or Netflix.",
};

/**
 * Bring your history, on its own (board BringHistory): the same step the
 * first run shows, opened from Settings' "Bring in" rows (`?from=`) and from
 * Home. `/tv-time` redirects here. Static: who you are is read in the
 * browser, so the page costs no server work of its own.
 */
export default function ImportPage() {
  return (
    <div className="w-full bg-page">
      <div className="mx-auto w-full max-w-app px-gutter pb-16 pt-6 sm:pt-12">
        <Suspense fallback={null}>
          <BringHistory wide />
        </Suspense>
      </div>
    </div>
  );
}
