"use client";

import { useEffect, useRef } from "react";
import type { SponsorBlockSegment } from "@/lib/sponsorblock";
import { decideSponsorBlockSkip } from "@/lib/sponsorblock";
import type { SponsorBlockPrefs } from "@/lib/sponsorblock-prefs";

type PlayerSeekAdapter = {
  currentTime: number;
  paused: boolean;
  /** The video has media to play (readyState >= 2). */
  canPlay: boolean;
  seek: (seconds: number) => void;
};

/** How long a skip may take to land before it is tried again. */
const LANDING_MS = 1500;
/** Tries per segment before giving up on it. */
const MAX_TRIES = 3;

export function useSponsorBlockAutoSkip(input: {
  adapter: PlayerSeekAdapter;
  segments: readonly SponsorBlockSegment[];
  prefs: SponsorBlockPrefs;
  isScrubbing: boolean;
  videoId: string;
}): void {
  const skippedRef = useRef<Set<string>>(new Set());
  // A skip that was asked for but not yet seen to land: a seek made before
  // the player has loaded (a segment at 0:00) can be undone when it starts.
  const pendingRef = useRef<{
    uuid: string;
    seekTo: number;
    at: number;
    tries: number;
  } | null>(null);
  const skipScopeKey = `${input.videoId}:${input.segments.length}`;
  const skipScopeKeyRef = useRef(skipScopeKey);
  if (skipScopeKeyRef.current !== skipScopeKey) {
    skippedRef.current.clear();
    pendingRef.current = null;
    skipScopeKeyRef.current = skipScopeKey;
  }

  const { currentTime, paused, canPlay, seek } = input.adapter;

  useEffect(() => {
    const pending = pendingRef.current;
    if (pending && currentTime >= pending.seekTo - 0.5) {
      // Landed: from now on, going back into the segment is the viewer's choice.
      skippedRef.current.add(pending.uuid);
      pendingRef.current = null;
    }
    if (!canPlay) return;
    const decision = decideSponsorBlockSkip({
      currentTime,
      segments: input.segments,
      skippedUuids: skippedRef.current,
      isScrubbing: input.isScrubbing,
      enabled: input.prefs.enabled,
      autoSkip: input.prefs.autoSkip,
      paused,
    });
    if (!decision) return;
    const { uuid } = decision.segment;
    const now = Date.now();
    const again = pendingRef.current?.uuid === uuid ? pendingRef.current : null;
    if (again) {
      if (now - again.at < LANDING_MS) return;
      if (again.tries >= MAX_TRIES) {
        skippedRef.current.add(uuid);
        pendingRef.current = null;
        return;
      }
    }
    pendingRef.current = {
      uuid,
      seekTo: decision.seekTo,
      at: now,
      tries: (again?.tries ?? 0) + 1,
    };
    seek(decision.seekTo);
  }, [
    currentTime,
    paused,
    canPlay,
    seek,
    input.isScrubbing,
    input.prefs.autoSkip,
    input.prefs.enabled,
    input.segments,
  ]);
}
