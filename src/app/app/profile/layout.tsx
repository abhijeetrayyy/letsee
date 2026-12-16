import type { Metadata } from "next";

/**
 * Everything under a profile: the profile itself, its year, its month and its
 * stub book. `/app/profile` on its own has no page (next.config sends it to
 * search, scoped to people), so this layout only ever wraps one person's pages.
 *
 * It used to describe itself as the people directory ("Discover people"), and
 * every page beneath that set no description or Open Graph of its own — a
 * private profile, a stub book, an unpublished year — unfurled in a chat as
 * "Discover people" pointing at `/app/profile`. Now the fallback is a neutral
 * line about a profile that names nobody and points nowhere, so it can't leak
 * whose page it is or send anyone to the wrong address.
 *
 * Title and description only; no canonical, no URL. A canonical set here is
 * inherited by every page beneath it, which is how `/app/profile/<user>/year/<year>`
 * once reported `/app/profile` as its canonical. A canonical belongs on the
 * page it names.
 */
const description = "What someone watched on letsee, who was there, and what they thought of it.";

export const metadata: Metadata = {
  title: "Profile",
  description,
  openGraph: {
    title: "A profile on letsee",
    description,
    type: "profile",
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
