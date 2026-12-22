/**
 * Who may read someone's diary: the rule the profile page applies before it
 * shows its diary fold (`canView` in app/app/profile/[id]/page.tsx), written
 * once for the pages that open a diary on their own (the stub book).
 *
 * It only decides what the page says. The rows themselves are read in the
 * browser under RLS (`diary_visible_to_viewer`, 133: the profile's visibility,
 * blocks and the diary switch), so a page that got this wrong would show an
 * empty book, never someone else's diary.
 */
export function diaryOpenTo(visibility: string | null | undefined, isOwner: boolean, follows: boolean, showDiary: boolean | null | undefined): boolean {
  if (isOwner) return true;
  if (showDiary === false) return false;
  const v = String(visibility ?? "public").toLowerCase().trim();
  if (v === "public") return true;
  return v === "followers" && follows;
}
