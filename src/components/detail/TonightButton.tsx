"use client";

import { useContext, useState } from "react";
import useSWR, { mutate as mutateSWR } from "swr";
import toast from "react-hot-toast";
import { Check, LoaderCircle } from "lucide-react";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { markToast } from "@components/ds/markToast";
import { rememberKey } from "@components/buttons/SaveContext";
import { fetchPlan, planColumns, planWhen, writePlan } from "@/lib/logging/plan";
import { todayIso } from "@/utils/viewings";

/**
 * Add to tonight's shortlist: on your Watch later, planned for tonight — the
 * same plan the mark sheet's "Tonight" writes, and it lapses to someday
 * tomorrow. Only before you've started it: Watch later is for what you haven't
 * seen, so a film you've watched has no button here.
 */
export default function TonightButton({ itemId, itemName, imageUrl, genres, adult }: { itemId: string; itemName: string; imageUrl: string | null; genres: string[]; adult: boolean }) {
  const { user, status: authStatus } = useAuth();
  const me = authStatus === "ok" ? user?.id ?? null : null;
  const { getStatus, setStatus, loading } = useContext(UserPrefrenceContext);
  const status = getStatus(itemId, "movie") ?? null;
  const saved = status === "watchlist";
  const item = { itemId, itemType: "movie" as const };
  const { data: plan } = useSWR(me && saved ? ["save-plan", me, "movie", itemId] : null, () => fetchPlan(me!, item), { revalidateOnFocus: false });
  const [busy, setBusy] = useState(false);
  if (!me || loading || (status !== null && !saved)) return null;

  const today = todayIso();
  const on = saved && planWhen(plan ?? null, today) === "tonight";

  const mark = (to: "watchlist" | null) => setStatus({ itemId, mediaType: "movie", name: itemName, imgUrl: imageUrl ?? undefined, adult, genres, status: to, keepData: true, dated: false });
  const write = async (columns: Parameters<typeof writePlan>[2]) => {
    const error = await writePlan(me, item, columns);
    if (error) toast.error(error);
    // By key, not the hook's own mutate: before it was saved, this read had no key.
    await mutateSWR(["save-plan", me, "movie", itemId]);
    void mutateSWR(rememberKey(me, "movie", itemId));
    return !error;
  };

  const press = async () => {
    if (busy) return;
    setBusy(true);
    const before = { save_for: plan?.saveFor ?? null, save_for_date: plan?.saveForDate ?? null };
    if (!saved) {
      const r = await mark("watchlist");
      if (!r.ok) {
        setBusy(false);
        toast.error(r.message ?? "That didn't save. Check your connection and try again.");
        return;
      }
    }
    const ok = await write(planColumns(on ? "someday" : "tonight", today));
    setBusy(false);
    if (!ok) return;
    markToast({
      id: `tonight-${itemId}`,
      text: on ? "Off tonight's shortlist" : "On tonight's shortlist",
      hint: on ? "It's still on your Watch later." : saved ? undefined : "And added to your Watch later.",
      // Back to exactly what was there: the plan it had, or not on the list at all.
      undo: () => void (saved ? write(before) : mark(null)),
    });
  };

  return (
    <button type="button" onClick={() => void press()} disabled={busy} aria-pressed={on} className="mt-4 flex h-11.5 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-ink-0 ring-1 ring-inset ring-ink-0 transition-colors hover:bg-hover disabled:opacity-60 lg:h-11">
      {busy ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden /> : on ? <Check className="size-4" aria-hidden /> : null}
      {on ? "On tonight's shortlist" : "Add to tonight's shortlist"}
    </button>
  );
}
