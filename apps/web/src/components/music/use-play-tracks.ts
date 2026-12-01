"use client";

import { useMusicPlayer } from "@/components/music-app/music-player";

/**
 * Plays music in the Music app's own player (music-app/music-player.tsx):
 * a list from a track, or YouTube Music's radio for one.
 */
export function usePlayTracks() {
  const player = useMusicPlayer();
  return {
    play: player.playTracks,
    radio: player.playRadio,
    busy: false,
  };
}
