import type { Metadata } from "next";
import ChainGame from "@components/play/ChainGame";

export const metadata: Metadata = {
  title: "Cast chain",
  robots: { index: false, follow: false },
};

/** Cast chain: two actors, linked through films. Static; the round runs in the browser. */
export default function ChainPage() {
  return <ChainGame />;
}
