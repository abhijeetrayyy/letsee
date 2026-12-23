"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Check, Copy, Share } from "lucide-react";
import { inviteSomeone } from "@components/home/v2/parts";
import { inviteUrl } from "@/lib/people/invite";

/** Your invite link, on the one dark card (board FindPeople). */
export default function InviteCard({ username }: { username: string | null }) {
  const [copied, setCopied] = useState(false);
  if (!username) return null;
  const url = inviteUrl(username);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error(`Couldn't copy. The link is ${url}`);
    }
  };
  return (
    <section aria-labelledby="your-link" data-theme="dark" className="flex flex-col gap-2.5 rounded-card bg-page p-4.5 text-ink-0">
      <h2 id="your-link" className="font-mono text-xs font-medium uppercase tracking-wider text-accent">
        Your invite link
      </h2>
      <p className="truncate font-mono text-base font-medium lg:text-sm">{url.replace(/^https?:\/\/(www\.)?/, "")}</p>
      <p className="text-sm text-ink-400 text-pretty">Send it to the people you watch with. When they join from it, they land in a room with you.</p>
      <div className="mt-1 flex gap-2">
        <button type="button" onClick={() => void copy()} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-inverse text-sm font-semibold text-ink-900 transition-colors hover:bg-inverse-2">
          {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
        </button>
        <button type="button" onClick={() => void inviteSomeone(username)} className="btn-secondary h-11 px-4.5 text-sm">
          <Share className="size-4" aria-hidden />
          Share
        </button>
      </div>
    </section>
  );
}
