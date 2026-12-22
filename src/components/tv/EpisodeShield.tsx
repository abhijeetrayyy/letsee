"use client";

import { Shield, ShieldOff } from "lucide-react";
import PhoneBar from "@components/ds/PhoneBar";
import { ShieldBarButton } from "./ShieldSwitch";
import { useEpisodeShield } from "./useEpisodeShield";

/**
 * The spoiler shield on an episode (EpisodePhone board): the series page's own
 * button in the phone's bar, and a pill at the band's top right on wider
 * screens. It says how the shield stands and turns it off or on for this
 * visit; the default is in Settings.
 */
export default function EpisodeShield({ showId }: { showId: string }) {
  const shield = useEpisodeShield(showId, null, null);
  if (!shield.ready) return null;
  const Icon = shield.shield ? Shield : ShieldOff;
  return (
    <>
      <PhoneBar>
        <ShieldBarButton on={shield.shield} onToggle={shield.toggleShield} compact={!shield.signedIn} />
      </PhoneBar>
      <button
        type="button"
        onClick={shield.toggleShield}
        aria-pressed={shield.shield}
        title={shield.overridden ? "Changed for this visit. Your default is in Settings, under Spoilers." : "For this visit. Change the default in Settings, under Spoilers."}
        className="absolute right-gutter top-8 hidden h-10 items-center gap-2 rounded-full bg-page/70 px-3.5 text-sm font-medium text-ink-0 transition-colors hover:bg-hover md:inline-flex"
      >
        <Icon className={`size-4 ${shield.shield ? "text-accent" : "text-ink-500"}`} aria-hidden />
        Spoiler shield {shield.shield ? "on" : "off"}
      </button>
    </>
  );
}
