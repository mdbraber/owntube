import type { UnifiedVideo } from "@web/server/catalog/types";
import type { WebMusicItem } from "@web/server/music/catalog";
import type { Nav } from "@/lib/navigation";
import { trpcClient } from "@/lib/trpc";

export type MusicItem = WebMusicItem;

/** Where a music tile leads: a page of its own, or (a track) straight to play. */
export type MusicPage =
  | { kind: "album"; id: string }
  | { kind: "playlist"; id: string }
  | { kind: "artist"; id: string }
  | { kind: "mood"; params: string; title: string }
  | { kind: "search" };

export function pageOf(item: MusicItem): MusicPage | null {
  switch (item.kind) {
    case "album":
    case "playlist":
    case "artist":
      return { kind: item.kind, id: item.id };
    default:
      return null;
  }
}

/** A track as the player's context list holds it: the artists stand in for the channel. */
export function trackAsVideo(track: MusicItem): UnifiedVideo {
  const artist = track.artists[0];
  return {
    videoId: track.id,
    title: track.title,
    ...(artist?.channelId ? { channelId: artist.channelId } : {}),
    ...(track.artists.length > 0
      ? { channelName: track.artists.map((a) => a.name).join(", ") }
      : {}),
    ...(track.thumbnailUrl ? { thumbnailUrl: track.thumbnailUrl } : {}),
    ...(track.durationSec ? { durationSeconds: track.durationSec } : {}),
    isShort: false,
  };
}

export function artistLine(item: MusicItem): string | undefined {
  return item.artists.length > 0
    ? item.artists.map((a) => a.name).join(", ")
    : item.subtitle;
}

/**
 * Plays `tracks` from `start` in the ordinary player, the list as its
 * context: Next and autoplay walk through it, as with a playlist.
 */
export function playTracks(
  nav: Nav,
  tracks: readonly MusicItem[],
  start: number,
  label: string,
): void {
  const first = tracks[start];
  if (!first) return;
  if (nav.playMusic) {
    nav.playMusic(tracks, start, label);
    return;
  }
  nav.openVideo(first.id, {
    resumeSeconds: 0,
    context: {
      source: "playlist",
      label,
      videos: tracks.slice(start).map(trackAsVideo),
    },
  });
}

/** YouTube Music's radio for a track: the track, then what it would play after it. */
export async function startRadio(nav: Nav, track: MusicItem): Promise<void> {
  const up = await trpcClient.music.upNext
    .query({ videoId: track.id })
    .catch(() => ({ tracks: [] as MusicItem[] }));
  const tracks = up.tracks.some((t) => t.id === track.id)
    ? up.tracks
    : [track, ...up.tracks];
  playTracks(
    nav,
    tracks,
    Math.max(
      0,
      tracks.findIndex((t) => t.id === track.id),
    ),
    `${track.title} radio`,
  );
}

/** Fisher–Yates, on a copy. */
export function shuffled<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}
