import type { Metadata } from "next";
import PlayHub from "@components/play/PlayHub";

export const metadata: Metadata = {
  title: "Play",
  description: "Games you play with your people.",
  robots: { index: false, follow: false },
};

/**
 * Play (docs/design/BUILD_PLAN.md, phase 6). Static: the puzzles are a
 * static chunk and every read about you or your people is the browser's own,
 * under RLS, so a visit costs no server render.
 */
export default function PlayPage() {
  return <PlayHub />;
}
