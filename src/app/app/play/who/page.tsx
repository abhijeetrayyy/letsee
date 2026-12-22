import { Suspense } from "react";
import type { Metadata } from "next";
import WhoGame from "@components/play/WhoGame";

export const metadata: Metadata = {
  title: "Who said it?",
  robots: { index: false, follow: false },
};

/**
 * Who said it?: a round in a group room. Static; the group (`?room=`) is
 * read in the browser, which is why the game sits in a Suspense boundary.
 */
export default function WhoPage() {
  return (
    <Suspense fallback={<div data-theme="dark" data-film-top data-film-page className="min-h-screen bg-page" />}>
      <WhoGame />
    </Suspense>
  );
}
