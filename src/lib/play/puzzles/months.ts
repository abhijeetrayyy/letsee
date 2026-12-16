// Written by scripts/puzzles/build.ts. Each month is its own static chunk, fetched only when a game needs it.
import type { PuzzleMonth } from "@/lib/play/types";

export const MONTHS: Record<string, () => Promise<PuzzleMonth>> = {
  "2026-12": () => import("./2026-12.json").then((m) => m.default as unknown as PuzzleMonth),
  "2027-01": () => import("./2027-01.json").then((m) => m.default as unknown as PuzzleMonth),
};
