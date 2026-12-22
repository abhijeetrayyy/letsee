import { getPosterUrl } from "@/utils/imageUrl";
import { stillUrl, type TitleStill } from "./useFilm";

/**
 * A film's picture, filling whatever it's put in: its poster, cropped, from
 * the first paint, and its still over that once it's known. Fades and words
 * are the caller's.
 */
export default function FilmStill({
  film,
  poster,
  size = "w780",
  eager = false,
}: {
  film: TitleStill | null;
  poster: string | null;
  size?: "w780" | "w1280";
  /** On the first screen: don't wait for the scroll. */
  eager?: boolean;
}) {
  return (
    <span aria-hidden className="absolute inset-0 block overflow-hidden bg-hover">
      {(poster || film?.poster) && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={getPosterUrl(poster ?? film?.poster, "w342")} alt="" loading={eager ? undefined : "lazy"} decoding="async" className="absolute inset-0 size-full object-cover object-[50%_25%]" />
      )}
      {film?.still && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={stillUrl(film.still, size)} alt="" loading={eager ? undefined : "lazy"} decoding="async" className="img-fade absolute inset-0 size-full object-cover" />
      )}
    </span>
  );
}
