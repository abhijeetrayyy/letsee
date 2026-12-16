import DecideDuel from "@components/tonight/DecideDuel";

export const metadata = {
  title: "Decide tonight",
  robots: { index: false, follow: false },
};

/**
 * One evening being decided (boards DecideSwipe, DecideMatch). Private and
 * static: the session, the twelve and everyone's progress are read in the
 * browser under the viewer's own row-level security.
 */
export default async function DecideNightPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DecideDuel sessionId={Number(id)} />;
}
