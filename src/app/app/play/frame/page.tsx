import type { Metadata } from "next";
import FrameGame from "@components/play/FrameGame";

export const metadata: Metadata = {
  title: "Frame of the day",
  robots: { index: false, follow: false },
};

/** Frame of the day: five clues, one film. Static; the round runs in the browser. */
export default function FramePage() {
  return <FrameGame />;
}
