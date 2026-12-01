"use client";

import Link from "next/link";
import { MusicArtists } from "@/components/music/music-artists";
import { usePlayTracks } from "@/components/music/use-play-tracks";
import {
  LibraryButton,
  libraryKey,
  useLibrarySaved,
} from "@/components/music-app/library-buttons";
import { useMusicPlayer } from "@/components/music-app/music-player";
import { TrackMenu } from "@/components/music-app/track-menu";
import { formatDuration } from "@/lib/video-display";
import type { WebMusicItem } from "@/server/music/catalog";

/**
 * Tracks in order. Clicking one plays the list from there (the rest queued);
 * the radio button plays YouTube Music's radio for that track instead.
 */
export function MusicTrackList({
  tracks,
  numbered = false,
  showAlbum = true,
  showThumbnails = true,
}: {
  tracks: readonly WebMusicItem[];
  numbered?: boolean;
  showAlbum?: boolean;
  showThumbnails?: boolean;
}) {
  const { play, radio, busy } = usePlayTracks();
  const { signedIn, saved } = useLibrarySaved(tracks);
  const playing = useMusicPlayer().current?.id;
  if (tracks.length === 0)
    return (
      <p className="py-6 text-center text-sm text-[hsl(var(--muted-foreground))]">
        No tracks.
      </p>
    );
  return (
    <ol className="m-0 list-none divide-y divide-[hsl(var(--border)_/_0.6)] p-0">
      {tracks.map((t, i) => (
        <li
          key={`${t.id}-${i}`}
          className="group flex items-center gap-3 rounded-md px-2 py-2 hover:bg-[hsl(var(--muted)_/_0.5)]"
        >
          <button
            type="button"
            disabled={busy}
            onClick={() => play(tracks, i)}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left disabled:cursor-wait"
            title={`Play from ${t.title}`}
          >
            {numbered ? (
              <span className="w-6 shrink-0 text-right font-mono text-xs tabular-nums text-[hsl(var(--muted-foreground))]">
                {i + 1}
              </span>
            ) : null}
            {showThumbnails && t.thumbnailUrl ? (
              // biome-ignore lint/performance/noImgElement: gateway-proxied image, sized by CSS.
              <img
                src={t.thumbnailUrl}
                alt=""
                loading="lazy"
                className="h-10 w-10 shrink-0 rounded object-cover"
              />
            ) : null}
            <span className="min-w-0 flex-1">
              <span
                className={`block truncate text-sm font-medium ${t.id === playing ? "text-[#ff4e6b]" : "text-[hsl(var(--foreground))]"}`}
              >
                {t.title}
              </span>
              <span className="block truncate text-xs text-[hsl(var(--muted-foreground))]">
                {t.artists.length > 0 ? (
                  <MusicArtists artists={t.artists} />
                ) : (
                  t.subtitle
                )}
              </span>
            </span>
          </button>
          {showAlbum && t.album ? (
            <Link
              href={`/music/album/${encodeURIComponent(t.album.id)}`}
              className="hidden w-48 shrink-0 truncate text-xs text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:underline md:block"
            >
              {t.album.name}
            </Link>
          ) : null}
          <button
            type="button"
            disabled={busy}
            onClick={() => radio(t)}
            className="shrink-0 cursor-pointer rounded-full p-1.5 text-[hsl(var(--muted-foreground))] opacity-0 transition hover:bg-[hsl(var(--accent))] hover:text-[hsl(var(--foreground))] focus-visible:opacity-100 group-hover:opacity-100 max-md:opacity-100"
            title="Start radio"
            aria-label={`Start radio from ${t.title}`}
          >
            <RadioGlyph />
          </button>
          {signedIn ? (
            <LibraryButton item={t} saved={saved.has(libraryKey(t))} />
          ) : null}
          <span className="w-12 shrink-0 text-right font-mono text-xs tabular-nums text-[hsl(var(--muted-foreground))]">
            {t.durationSec ? formatDuration(t.durationSec) : ""}
          </span>
          <TrackMenu track={t} />
        </li>
      ))}
    </ol>
  );
}

export function RadioGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-4 w-4"
    >
      <circle cx="12" cy="12" r="2" />
      <path d="M16.24 7.76a6 6 0 0 1 0 8.48M7.76 16.24a6 6 0 0 1 0-8.48M19.07 4.93a10 10 0 0 1 0 14.14M4.93 19.07a10 10 0 0 1 0-14.14" />
    </svg>
  );
}
