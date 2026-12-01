"use client";

import { MusicArtists } from "@/components/music/music-artists";
import { MusicError, MusicLoading } from "@/components/music/music-status";
import {
  MusicTrackList,
  RadioGlyph,
} from "@/components/music/music-track-list";
import { usePlayTracks } from "@/components/music/use-play-tracks";
import {
  LibraryButton,
  useLibrarySaved,
} from "@/components/music-app/library-buttons";
import { trpc } from "@/trpc/react";

/** An album or a playlist: cover, header, Play / Shuffle / Radio, tracks. */
export function MusicCollectionClient({
  kind,
  id,
}: {
  kind: "album" | "playlist";
  id: string;
}) {
  const opts = { staleTime: 30 * 60_000, retry: 1 } as const;
  const album = trpc.music.album.useQuery(
    { albumId: id },
    { ...opts, enabled: kind === "album" },
  );
  const playlist = trpc.music.playlist.useQuery(
    { playlistId: id },
    { ...opts, enabled: kind === "playlist" },
  );
  const query = kind === "album" ? album : playlist;
  const { play, radio, busy } = usePlayTracks();
  const { signedIn, saved } = useLibrarySaved([{ kind, id }]);
  if (query.isPending) return <MusicLoading what={kind} />;
  if (query.isError) return <MusicError what={`this ${kind}`} />;
  const c = query.data;
  const shuffled = () => {
    const list = [...c.tracks];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [
        list[j] as (typeof list)[number],
        list[i] as (typeof list)[number],
      ];
    }
    return list;
  };
  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end">
        {c.thumbnailUrl ? (
          // biome-ignore lint/performance/noImgElement: gateway-proxied image, sized by CSS.
          <img
            src={c.thumbnailUrl}
            alt=""
            className="aspect-square w-48 shrink-0 rounded-[var(--radius-card)] object-cover shadow-lg sm:w-56"
          />
        ) : null}
        <div className="min-w-0 space-y-1.5">
          {c.subtitle ? (
            <p className="m-0 font-mono text-[11px] font-semibold uppercase tracking-widest text-[hsl(var(--muted-foreground))]">
              {c.subtitle}
            </p>
          ) : null}
          <h1 className="m-0 text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl">
            {c.title}
          </h1>
          {c.artists.length > 0 ? (
            <p className="m-0 text-sm font-medium">
              <MusicArtists artists={c.artists} />
            </p>
          ) : null}
          {c.secondSubtitle ? (
            <p className="m-0 text-sm text-[hsl(var(--muted-foreground))]">
              {c.secondSubtitle}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              disabled={busy || c.tracks.length === 0}
              onClick={() => play(c.tracks)}
              className="cursor-pointer rounded-full bg-[hsl(var(--foreground))] px-5 py-2 text-sm font-semibold text-[hsl(var(--background))] disabled:opacity-60"
            >
              Play
            </button>
            <button
              type="button"
              disabled={busy || c.tracks.length === 0}
              onClick={() => play(shuffled())}
              className="cursor-pointer rounded-full border border-[hsl(var(--border))] px-5 py-2 text-sm font-semibold hover:bg-[hsl(var(--accent))] disabled:opacity-60"
            >
              Shuffle
            </button>
            {signedIn ? (
              <LibraryButton
                variant="pill"
                saved={saved.has(`${kind}:${id}`)}
                item={{
                  kind,
                  id,
                  title: c.title,
                  artists: c.artists,
                  ...(c.subtitle ? { subtitle: c.subtitle } : {}),
                  ...(c.thumbnailUrl ? { thumbnailUrl: c.thumbnailUrl } : {}),
                }}
              />
            ) : null}
            {c.tracks[0] ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => c.tracks[0] && radio(c.tracks[0])}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[hsl(var(--border))] px-5 py-2 text-sm font-semibold hover:bg-[hsl(var(--accent))] disabled:opacity-60"
              >
                <RadioGlyph /> Radio
              </button>
            ) : null}
          </div>
        </div>
      </header>
      {c.description ? (
        <p className="m-0 line-clamp-4 max-w-3xl whitespace-pre-line text-sm text-[hsl(var(--muted-foreground))]">
          {c.description}
        </p>
      ) : null}
      <MusicTrackList
        tracks={c.tracks}
        numbered={kind === "album"}
        showAlbum={kind === "playlist"}
        showThumbnails={kind === "playlist"}
      />
    </div>
  );
}
