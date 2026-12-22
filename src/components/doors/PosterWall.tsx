import { WALL, art, wallColumns } from "./wall";

const COLUMNS = 14;
const ROWS = 6;
/** The columns a phone shows: the middle of the wall. */
const ON_PHONE = [4, 9];

/**
 * The tilted wall of posters behind the front door and the account pages
 * (boards Landing, SignUp). Decoration only: it goes inside a dark band
 * (`data-theme="dark"`, `relative isolate overflow-hidden`), and the band's
 * own scrims go over it.
 *
 * Fourteen columns so a wide screen is covered to its edges. The posters
 * repeat, so that costs no more pictures; the columns a phone hides are lazy,
 * so a phone never asks for them.
 */
export default function PosterWall() {
  return (
    <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 -rotate-6 gap-3 lg:gap-4">
        {wallColumns(WALL, COLUMNS, ROWS).map((column, c) => {
          const phone = c >= ON_PHONE[0] && c < ON_PHONE[1];
          return (
            <div key={c} className={`w-26 shrink-0 flex-col gap-3 lg:w-34 lg:gap-4 ${c % 2 ? "-mt-20 lg:-mt-26" : ""} ${phone ? "flex" : "hidden md:flex"}`}>
              {column.map((p, r) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={r} src={art(p.path, "w154")} alt="" loading={phone ? undefined : "lazy"} decoding="async" fetchPriority="low" className="aspect-2/3 w-full rounded-media bg-raised object-cover" />
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
