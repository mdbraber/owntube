"use client";

import { MuteIcon } from "@/components/player/player-icons";
import type { PlayerAdapter } from "@/components/player/player-types";

/**
 * "Tap to unmute" over the video while it plays muted only because the browser
 * refused unmuted autoplay (see lib/autoplay-muted.ts). The tap is the user
 * gesture the browser wanted, so unmuting from it is allowed.
 */
// Below the top bar: top-left is the touch minimize chevron.
export function UnmutePrompt({ adapter }: { adapter: PlayerAdapter }) {
  if (!adapter.autoplayMuted) return null;
  return (
    <div className="pointer-events-none absolute left-3 top-14 z-40">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          adapter.toggleMuted();
        }}
        className="pointer-events-auto flex items-center gap-2 rounded-full bg-black/80 px-3 py-2 text-xs font-medium text-white shadow-lg hover:bg-black/90 sm:text-sm"
      >
        <MuteIcon className="h-4 w-4" />
        Tap to unmute
      </button>
    </div>
  );
}
