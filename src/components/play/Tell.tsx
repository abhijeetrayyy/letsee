"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Send } from "lucide-react";
import { markToast } from "@components/ds/markToast";
import { linkTo, sendToPerson, unsendToPerson } from "@/lib/play/send";
import type { PlayPerson } from "@/lib/play/results";

/**
 * "Tell priya", "Nudge sam": one plain message into your room with them,
 * with a link back to the game, sent only when pressed. Undo deletes it.
 */
export function TellButton({
  me,
  person,
  verb,
  text,
  path,
  primary = false,
  className = "min-h-11 px-5",
}: {
  me: string;
  person: PlayPerson;
  verb: "Tell" | "Nudge";
  text: string;
  path: string;
  primary?: boolean;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const send = async () => {
    if (state !== "idle") return;
    setState("sending");
    const id = await sendToPerson(me, person.id, `${text} ${linkTo(path)}`);
    if (!id) {
      setState("idle");
      toast.error("That didn't send. Check your connection and try again.");
      return;
    }
    setState("sent");
    markToast({
      text: `Sent to ${person.username}.`,
      undo: () => {
        void unsendToPerson(id).then(() => setState("idle"));
      },
    });
  };
  const label = state === "sent" ? `Sent to ${person.username}` : `${verb} ${person.username}`;
  return (
    <button type="button" onClick={() => void send()} disabled={state !== "idle"} className={`${primary ? "btn-primary" : "btn-secondary"} ${className} disabled:opacity-70`}>
      {primary && <Send className="size-4 shrink-0" aria-hidden />}
      <span className="truncate">{state === "sending" ? "Sending…" : label}</span>
    </button>
  );
}
