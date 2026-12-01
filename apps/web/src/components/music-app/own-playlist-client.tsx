"use client";

import { MusicTrackList } from "@/components/music/music-track-list";
import {
  PlayAllButtons,
  videoAsTrack,
} from "@/components/music-app/library-page";
import { trpc } from "@/trpc/react";

/** An OwnTube playlist as an album-like page: cover, Play / Shuffle, its songs. */
export function OwnPlaylistClient({ playlistId }: { playlistId: number }) {
  const detail = trpc.playlists.detail.useQuery({ playlistId });
  const items = trpc.playlists.itemsDetailed.useQuery({ playlistId });
  const tracks = (items.data ?? []).map(videoAsTrack);
  const cover = tracks[0]?.thumbnailUrl;
  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end">
        {cover ? (
          // biome-ignore lint/performance/noImgElement: gateway-proxied image, sized by CSS.
          <img
            src={cover}
            alt=""
            className="aspect-square w-48 shrink-0 rounded-md object-cover shadow-lg sm:w-56"
          />
        ) : (
          <div className="aspect-square w-48 shrink-0 rounded-md bg-white/10 sm:w-56" />
        )}
        <div className="min-w-0 space-y-2">
          <p className="m-0 text-white/60 text-xs uppercase tracking-widest">
            Your playlist
          </p>
          <h1 className="m-0 font-extrabold text-3xl tracking-tight sm:text-4xl">
            {detail.data?.name ?? ""}
          </h1>
          <p className="m-0 text-sm text-white/60">
            {tracks.length} {tracks.length === 1 ? "song" : "songs"}
          </p>
          <PlayAllButtons tracks={tracks} />
        </div>
      </header>
      {items.isLoading ? null : <MusicTrackList tracks={tracks} />}
    </div>
  );
}
