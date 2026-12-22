/**
 * The pictures on the pages people see before they're in (boards Landing,
 * SignUp, Welcome): films and series people on letsee have logged and loved,
 * as TMDB image paths. A fixed list, so those pages read nothing to draw
 * themselves; the images come straight from TMDB, small (no Vercel image
 * optimisation, EXECUTION.md §4).
 */
export type WallPoster = { name: string; path: string };

/** A TMDB image at a size: w154 for a wall poster, w300 for an episode's still, w780 for a picture across a card. */
export function art(path: string, size: "w92" | "w154" | "w300" | "w342" | "w780" | "w1280" = "w154"): string {
  return `https://image.tmdb.org/t/p/${size}${path}`;
}

/** The titles the front door's examples are about: a poster each, and a picture where one is shown wide. */
export const TITLES = {
  rrr: { poster: "/wE0I6efAW4cDDmZQWtwZMOW44EJ.jpg", wide: "/i0Y0wP8H6SRgjr6QmuwbtQbS24D.jpg" },
  dune2: { poster: "/6izwz7rsy95ARzTR3poZ8H6c5pp.jpg", wide: "/24Ov8wnusgnzXwjV1eDm0Lzo5da.jpg" },
  pastLives: { poster: "/k3waqVXSnvCZWfJYNtdamTgTtTA.jpg", wide: "/7HR38hMBl23lf38MAN63y4pKsHz.jpg" },
  aboutTime: { poster: "/ls6zswrOZVhCXQBh96DlbnLBajM.jpg" },
  panchayat: { poster: "/88SrKf1qnkhiCUp4HYkETyWPuoy.jpg" },
  scam1992: { poster: "/cBVPwBSVNSVtQocQfyHPFqoIohj.jpg" },
  rocketBoys: { poster: "/oCE0UGhIy7VdRV2mZOOCPRlLEoa.jpg" },
  yesMan: { poster: "/8Vk2nQF1kY34x53YnWd5zDaTht.jpg" },
  mughalEAzam: { poster: "/lKfNZUh9CRp1EHjxgNGtrbvm55.jpg" },
  gangubai: { poster: "/x9ihTw6lJzPRiM2imWoER42FBZZ.jpg" },
  slowHorses: { poster: "/AdYr4DjOgXvDUMwu6vEhZy1Rnxk.jpg" },
} as const;

/** Slow Horses, season one: the stills of episodes three to six. */
export const SLOW_HORSES_STILLS = {
  e3: "/7JU302Tf3afLyn0m6ENQwkzhWzw.jpg",
  e4: "/iwD7NKfSLK7wbl9Psrkl1JryHnh.jpg",
  e5: "/r1h2s5XoPnYObXa4fLQBMzPQ7ws.jpg",
  e6: "/kvavIgDPCRiKHDbFHhjiuGjiwE2.jpg",
} as const;

export const WALL: WallPoster[] = [
  { name: "Interstellar", path: "/yQvGrMoipbRoddT0ZR8tPoR7NfX.jpg" },
  { name: "Mughal-e-Azam", path: TITLES.mughalEAzam.poster },
  { name: "Parasite", path: "/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg" },
  { name: "The Lunchbox", path: "/jSOiz1h97i3qwjZJXY8SeLvjPsl.jpg" },
  { name: "Peaky Blinders", path: "/vUUqzWa2LnHIVqkaKVlVGkVcZIW.jpg" },
  { name: "Your Name.", path: "/vfJFJPepRKapMd5G2ro7klIRysq.jpg" },
  { name: "Dune: Part Two", path: TITLES.dune2.poster },
  { name: "A Separation", path: "/xQadpnoLokxzN3hRpCPbBGpxsiz.jpg" },
  { name: "Whiplash", path: "/7fn624j5lj3xTme2SgiLCeuedmO.jpg" },
  { name: "RRR", path: TITLES.rrr.poster },
  { name: "Her", path: "/eCOtqtfvn7mxGl6nfmq4b1exJRc.jpg" },
  { name: "Tumbbad", path: "/z1xOCxw780WFJC5uCTMfCkQ4Agi.jpg" },
  { name: "Past Lives", path: TITLES.pastLives.poster },
  { name: "Meiyazhagan", path: "/ngDEH7YqVaMCAD4LpNxRl6ScJnw.jpg" },
  { name: "Get Out", path: "/tFXcEccSQMf3lfhfXKSU9iRBpa3.jpg" },
  { name: "Up", path: "/mFvoEwSfLqbcWwFsDjQebn9bzFe.jpg" },
  { name: "Gangubai Kathiawadi", path: TITLES.gangubai.poster },
  { name: "Manjummel Boys", path: "/bswrtewwthpsh6nABiqKevU4UBI.jpg" },
  { name: "The Social Network", path: "/n0ybibhJtQ5icDqTp8eRytcIHJx.jpg" },
  { name: "About Time", path: TITLES.aboutTime.poster },
  { name: "Life of Pi", path: "/iLgRu4hhSr6V1uManX6ukDriiSc.jpg" },
  { name: "Inception", path: "/xlaY2zyzMfkhk0HSC5VUwzoZPU1.jpg" },
  { name: "Panchayat", path: TITLES.panchayat.poster },
  { name: "Pride & Prejudice", path: "/o8UhmEbWPHmTUxP0lMuCoqNkbB3.jpg" },
  { name: "Lucky Baskhar", path: "/a47JQFl9L7VDa79tEvnTOJe0rPa.jpg" },
  { name: "Blade Runner 2049", path: "/gajva2L0rPYkEWjzgFlBXCAVBE5.jpg" },
  { name: "Slow Horses", path: TITLES.slowHorses.poster },
  { name: "WALL·E", path: "/hbhFnRzzg6ZDmm8YAmxBnQpQIPh.jpg" },
  { name: "Maharaja", path: "/s0m4TM1XRAftQStgKpw024RvkJo.jpg" },
  { name: "Catch Me If You Can", path: "/ctjEj2xM32OvBXCq8zAdK3ZrsAj.jpg" },
  { name: "The Godfather", path: "/3bhkrj58Vtu7enYsRolD1fZdja1.jpg" },
  { name: "Oppenheimer", path: "/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg" },
  { name: "New Girl", path: "/8oCqMlKKomCArVtyOjRzMN6g40Z.jpg" },
  { name: "A Silent Voice", path: "/tuFaWiqX0TXoWu7DGNcmX3UW7sT.jpg" },
  { name: "The Matrix", path: "/dXNAPwY7VrqMAo51EKhhCJfaGb5.jpg" },
];

/** One poster off the wall, by name. */
export function wallPoster(name: string): string {
  return (WALL.find((w) => w.name === name) ?? WALL[0]).path;
}

/** A few to look up straight from the door, with their real TMDB ids. */
export const TRY: { name: string; type: "movie" | "tv"; id: number }[] = [
  { name: "Mughal-e-Azam", type: "movie", id: 44519 },
  { name: "Past Lives", type: "movie", id: 666277 },
  { name: "Dune: Part Two", type: "movie", id: 693134 },
  { name: "Slow Horses", type: "tv", id: 95480 },
];

/**
 * Columns for the wall, read straight down the list, so a poster comes round
 * again only six columns later and never beside itself.
 */
export function wallColumns(posters: WallPoster[], columns: number, perColumn: number): WallPoster[][] {
  return Array.from({ length: columns }, (_, c) => Array.from({ length: perColumn }, (_, r) => posters[(c * perColumn + r) % posters.length]));
}
