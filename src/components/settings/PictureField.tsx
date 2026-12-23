"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2 } from "lucide-react";
import Avatar from "@components/ui/Avatar";

/** Your picture: the face as everyone sees it, a photo to choose, and a way to take it off. */
export default function PictureField({ name, picture, error, onChoose, onRemove }: { name: string; picture: string | null; error?: string; onChoose: (file: File) => Promise<void>; onRemove: () => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const during = async (work: Promise<void>) => {
    setBusy(true);
    await work.finally(() => setBusy(false));
  };
  return (
    <div className="flex items-center gap-4">
      <Avatar src={picture} name={name} size={72} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
          <input
            ref={input}
            type="file"
            accept="image/*"
            tabIndex={-1}
            aria-label="Choose a photo"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              // The same photo can be chosen twice in a row.
              e.target.value = "";
              if (file) void during(onChoose(file));
            }}
          />
          <button type="button" onClick={() => input.current?.click()} disabled={busy} aria-busy={busy} aria-describedby="settings-photo-help" className="btn-secondary h-11 px-4.5 text-sm disabled:opacity-60">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImagePlus className="size-4" aria-hidden />}
            {busy ? "Saving…" : picture ? "Change your picture" : "Choose a photo"}
          </button>
          {picture && !busy && (
            <button type="button" onClick={() => void during(onRemove())} className="btn-ghost h-11 px-3.5 text-sm">
              Take it off
            </button>
          )}
        </div>
        <p id="settings-photo-help" aria-live="polite" className={`mt-1.5 text-xs ${error ? "text-danger" : "text-ink-500"}`}>
          {error ?? "People recognise a face before a name. It's cut to a small square before it leaves your device."}
        </p>
      </div>
    </div>
  );
}
