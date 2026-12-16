"use client";

import { useContext, useState } from "react";
import toast from "react-hot-toast";
import { Check, LoaderCircle } from "lucide-react";
import Link from "@components/ui/AppLink";
import Faces from "@components/ds/Faces";
import { useDetails } from "@components/ds/LogItButton";
import type { LoggedViewing } from "@components/ds/LogSheet";
import { markToast } from "@components/ds/markToast";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { deleteMyViewing, logViewing } from "@/lib/db/viewings";
import { names } from "@/lib/people/home";
import { tonightHref } from "@/lib/people/tonight";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { Hero } from "./parts";
import { morningKey, type MorningPick } from "./picks";

const ANSWERED = "letsee:morning-answered";

export function readMorningAnswered(): Set<string> {
  try {
    return new Set(JSON.parse(window.localStorage.getItem(ANSWERED) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

function setAnswered(key: string, on: boolean) {
  try {
    const list = [...readMorningAnswered()].filter((k) => k !== key);
    window.localStorage.setItem(ANSWERED, JSON.stringify(on ? [key, ...list].slice(0, 30) : list));
  } catch {
    // Remembered for this visit only.
  }
}

/**
 * The morning after (HomeMorning board): last night's plan — a Tonight
 * decision, a save lined up for last night, or a title opened last evening —
 * hasn't been logged. "Yes, log it" logs it for last night, with whoever it
 * was planned with on it, and opens the details already filled in, for stars
 * and words. "Not yet" asks nothing of anyone, and nobody is told.
 */
export default function MorningAfter({ pick, yesterday, me }: { pick: MorningPick; yesterday: string; me: { username: string; avatarUrl: string | null } | null }) {
  const { user } = useAuth();
  const { getStatus, setStatus, refreshPreferences } = useContext(UserPrefrenceContext);
  const [state, setState] = useState<"asking" | "busy" | "logged" | "notYet">("asking");
  const [entry, setEntry] = useState<LoggedViewing | null>(null);
  const title = { itemId: pick.itemId, itemType: pick.itemType, itemName: pick.itemName, imageUrl: pick.imageUrl };
  const details = useDetails(title, { onChanged: (e) => setEntry(e) });
  const key = morningKey(pick, yesterday);
  const who = names(pick.people.map((p) => p.username));
  const href = titlePath(pick.itemType, pick.itemId, pick.itemName);

  const logIt = async () => {
    if (!user || state === "busy") return;
    setState("busy");
    const previous = getStatus(pick.itemId, pick.itemType);
    const { viewing, error } = await logViewing({ ...title, watchedOn: yesterday, companions: pick.people.map((p) => ({ userId: p.id })) });
    if (error || !viewing) {
      setState("asking");
      toast.error(error ?? "Couldn't log that.");
      return;
    }
    const logged: LoggedViewing = { id: viewing.id, watchedOn: viewing.watchedOn, place: viewing.place, companions: viewing.companions };
    setEntry(logged);
    setState("logged");
    setAnswered(key, true);
    void refreshPreferences();
    details.open(logged);
    markToast({
      text: `Logged for last night${who ? `, with ${who}` : ""}`,
      undo: async () => {
        const undoError = await deleteMyViewing(user.id, logged.id);
        if (undoError) {
          toast.error(undoError);
          return;
        }
        if (previous !== "watched") await setStatus({ itemId: pick.itemId, status: previous, mediaType: pick.itemType, name: pick.itemName, imgUrl: pick.imageUrl ?? undefined, keepData: true });
        await refreshPreferences();
        setAnswered(key, false);
        setEntry(null);
        setState("asking");
      },
    });
  };

  const notYet = () => {
    setAnswered(key, true);
    setState("notYet");
  };
  const undoNotYet = () => {
    setAnswered(key, false);
    setState("asking");
  };

  const heading =
    pick.people.length > 0 ? (
      <>
        Morning. Did you and {who} watch <span className="italic">{pick.itemName}</span> last night?
      </>
    ) : (
      <>
        Morning. Did you watch <span className="italic">{pick.itemName}</span> last night?
      </>
    );
  const plan =
    pick.source === "decided" ? "You decided on it in Tonight last night." : pick.source === "linedUp" ? "It was lined up for last night." : "You opened it last evening.";
  const together = pick.people.length > 0 ? ` Log it once, with ${who} on it; ${pick.people.length === 1 ? "they say" : "each says"} if they were there and adds their own stars.` : " Log it once and it's in your diary for last night.";

  return (
    <>
    <Hero poster={getPosterUrl(pick.imageUrl, "w500")} eyebrow="The morning after" title={heading} name={pick.itemName} href={href} labelledBy="morning-after">
      {pick.people.length > 0 && (
        <div className="mt-4">
          <Faces people={[...pick.people, ...(me ? [me] : [])]} size={32} />
        </div>
      )}
      <div aria-live="polite">
        {state === "notYet" ? (
          <>
            <p className="mt-4 max-w-read text-base text-ink-300">No rush. It stays where it was, and nobody is told.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href={tonightHref(pick.people.map((p) => p.username))} className="btn-secondary min-h-11">
                Decide again tonight
              </Link>
              <button type="button" onClick={undoNotYet} className="btn-ghost min-h-11">
                Undo
              </button>
            </div>
          </>
        ) : state === "logged" ? (
          <>
            <p className="mt-4 flex max-w-read items-center gap-2 text-base text-ink-300">
              <Check className="size-4 shrink-0 text-accent" aria-hidden />
              In your diary for last night{who ? `, with ${who}` : ""}.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" onClick={() => details.open(entry)} className="btn-secondary min-h-11">
                Add stars and words
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-4 max-w-read text-base text-ink-300">
              {plan}
              {together}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" onClick={() => void logIt()} disabled={state === "busy"} className="btn-primary min-h-11 disabled:opacity-60">
                {state === "busy" ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
                Yes, log it
              </button>
              <button type="button" onClick={notYet} disabled={state === "busy"} className="btn-secondary min-h-11">
                Not yet
              </button>
            </div>
          </>
        )}
      </div>
    </Hero>
    {details.sheet}
    </>
  );
}
