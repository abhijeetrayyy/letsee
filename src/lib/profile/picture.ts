/** The sums behind a profile picture, apart from the sending of it (lib/profile/avatar) so they can be tested. */

/** The largest square in the middle of a picture. */
export function middleSquare(width: number, height: number): { x: number; y: number; side: number } {
  const side = Math.min(width, height);
  return { x: Math.round((width - side) / 2), y: Math.round((height - side) / 2), side };
}

/** The folder and file a picture's public address points at, when it's one of ours: `<person>/<when>.webp`. */
export function pathOf(url: string | null | undefined): string | null {
  const m = /\/storage\/v1\/object\/public\/avatars\/([^?#]+)/.exec(url ?? "");
  return m ? decodeURIComponent(m[1]) : null;
}
