/**
 * The front door's wall of posters (board Landing): films and series people
 * on letsee have logged and loved, as TMDB poster paths. A fixed list, so the
 * page reads nothing to draw it; the images come straight from TMDB at w154
 * (no Vercel image optimisation, EXECUTION.md §4).
 */
export type WallPoster = { name: string; path: string };

export const WALL: WallPoster[] = [
  { name: "Interstellar", path: "/yQvGrMoipbRoddT0ZR8tPoR7NfX.jpg" },
  { name: "Parasite", path: "/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg" },
  { name: "The Lunchbox", path: "/jSOiz1h97i3qwjZJXY8SeLvjPsl.jpg" },
  { name: "Peaky Blinders", path: "/vUUqzWa2LnHIVqkaKVlVGkVcZIW.jpg" },
  { name: "Your Name.", path: "/vfJFJPepRKapMd5G2ro7klIRysq.jpg" },
  { name: "A Separation", path: "/xQadpnoLokxzN3hRpCPbBGpxsiz.jpg" },
  { name: "Whiplash", path: "/7fn624j5lj3xTme2SgiLCeuedmO.jpg" },
  { name: "Tumbbad", path: "/z1xOCxw780WFJC5uCTMfCkQ4Agi.jpg" },
  { name: "Her", path: "/eCOtqtfvn7mxGl6nfmq4b1exJRc.jpg" },
  { name: "Dune", path: "/v1tRXZ4JtD2Iv6fjkPvT4GiwslV.jpg" },
  { name: "Meiyazhagan", path: "/ngDEH7YqVaMCAD4LpNxRl6ScJnw.jpg" },
  { name: "Get Out", path: "/tFXcEccSQMf3lfhfXKSU9iRBpa3.jpg" },
  { name: "Up", path: "/mFvoEwSfLqbcWwFsDjQebn9bzFe.jpg" },
  { name: "Manjummel Boys", path: "/bswrtewwthpsh6nABiqKevU4UBI.jpg" },
  { name: "The Social Network", path: "/n0ybibhJtQ5icDqTp8eRytcIHJx.jpg" },
  { name: "Life of Pi", path: "/iLgRu4hhSr6V1uManX6ukDriiSc.jpg" },
  { name: "Inception", path: "/xlaY2zyzMfkhk0HSC5VUwzoZPU1.jpg" },
  { name: "Pride & Prejudice", path: "/o8UhmEbWPHmTUxP0lMuCoqNkbB3.jpg" },
  { name: "Lucky Baskhar", path: "/a47JQFl9L7VDa79tEvnTOJe0rPa.jpg" },
  { name: "Blade Runner 2049", path: "/gajva2L0rPYkEWjzgFlBXCAVBE5.jpg" },
  { name: "WALL·E", path: "/hbhFnRzzg6ZDmm8YAmxBnQpQIPh.jpg" },
  { name: "Maharaja", path: "/s0m4TM1XRAftQStgKpw024RvkJo.jpg" },
  { name: "Catch Me If You Can", path: "/ctjEj2xM32OvBXCq8zAdK3ZrsAj.jpg" },
  { name: "The Godfather", path: "/3bhkrj58Vtu7enYsRolD1fZdja1.jpg" },
  { name: "Oppenheimer", path: "/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg" },
  { name: "New Girl", path: "/8oCqMlKKomCArVtyOjRzMN6g40Z.jpg" },
  { name: "A Silent Voice", path: "/tuFaWiqX0TXoWu7DGNcmX3UW7sT.jpg" },
  { name: "The Matrix", path: "/dXNAPwY7VrqMAo51EKhhCJfaGb5.jpg" },
];

/** A few to look up straight from the door, with their real TMDB ids. */
export const TRY: { name: string; type: "movie" | "tv"; id: number }[] = [
  { name: "The Lunchbox", type: "movie", id: 191714 },
  { name: "Interstellar", type: "movie", id: 157336 },
  { name: "Parasite", type: "movie", id: 496243 },
  { name: "Peaky Blinders", type: "tv", id: 60574 },
];

/** Columns for the wall: each a run of posters, offset so the rows don't line up. */
export function wallColumns(posters: WallPoster[], columns: number, perColumn: number): WallPoster[][] {
  return Array.from({ length: columns }, (_, c) => Array.from({ length: perColumn }, (_, r) => posters[(c * perColumn + r * 3 + c) % posters.length]));
}
