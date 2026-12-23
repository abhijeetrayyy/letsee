import PeopleClient from "./PeopleClient";

/**
 * People: who you follow and what they've been watching, and who else is here
 * (docs/design/PAGES.md §2). Rooms and Activity are its other two sides.
 *
 * The page itself is a static shell; everyone on it is read in the browser
 * under the viewer's own row-level security, so opening this tab costs no
 * server work. robots.txt disallows everything; `noindex` answers anything
 * that arrives anyway.
 */
export const metadata = {
  title: "People",
  robots: { index: false, follow: false },
};

export default function PeoplePage() {
  return <PeopleClient />;
}
