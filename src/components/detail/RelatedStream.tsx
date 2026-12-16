import MoreLikeThis from "@components/detail/MoreLikeThis";
import { getRelated } from "@/utils/relatedData";

/**
 * More like this, moved off the critical path.
 *
 * `getRelated` is measured at 2.1–5.4s cold — it walks keywords, people and
 * collections and pays the 120ms TMDB slot on every hop — and it feeds a
 * section at the very bottom of the page. Behind a Suspense boundary it costs
 * nothing anybody is looking at. The browser adds the maker's work and the
 * fans' favourites when the section comes near (MoreLikeThis).
 */
export default async function RelatedStream({
  maker,
  ...args
}: Parameters<typeof getRelated>[0] & { maker: { id: number; name: string; role: "director" | "creator" } | null }) {
  const items = (await getRelated(args)) ?? [];
  return <MoreLikeThis items={items} seed={{ id: args.id, mediaType: args.mediaType, title: args.title }} maker={maker} />;
}
