"use client";

import Link from "next/link";
import { musicHref } from "@/components/music/music-links";
import { MusicShelfRow } from "@/components/music/music-shelf";
import { MusicError, MusicLoading } from "@/components/music/music-status";
import { MusicTrackList } from "@/components/music/music-track-list";
import { usePlayTracks } from "@/components/music/use-play-tracks";
import { cn } from "@/lib/utils";
import { trpc } from "@/trpc/react";

export function MusicSearchClient({ q }: { q: string }) {
  const query = trpc.music.search.useQuery(
    { q },
    { staleTime: 30 * 60_000, retry: 1 },
  );
  const { radio, busy } = usePlayTracks();
  if (query.isPending) return <MusicLoading what="results" />;
  if (query.isError) return <MusicError what="results" />;
  const r = query.data;
  const top = r.top;
  const topHref = top ? musicHref(top) : null;
  const empty =
    !top &&
    [r.songs, r.videos, r.albums, r.artists, r.playlists].every(
      (l) => l.length === 0,
    );
  if (empty)
    return (
      <p className="py-10 text-center text-sm text-[hsl(var(--muted-foreground))]">
        Nothing found for “{q}”.
      </p>
    );
  return (
    <div className="space-y-8">
      {top ? (
        <section className="space-y-3">
          <h2 className="m-0 text-xl font-bold tracking-tight">Top result</h2>
          <div className="flex items-center gap-4 rounded-[var(--radius-card)] border border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.35)] p-4">
            {top.thumbnailUrl ? (
              // biome-ignore lint/performance/noImgElement: gateway-proxied image, sized by CSS.
              <img
                src={top.thumbnailUrl}
                alt=""
                className={cn(
                  "h-24 w-24 shrink-0 object-cover",
                  top.kind === "artist" ? "rounded-full" : "rounded-md",
                )}
              />
            ) : null}
            <div className="min-w-0">
              <p className="m-0 truncate text-2xl font-extrabold">
                {topHref ? (
                  <Link href={topHref} className="hover:underline">
                    {top.title}
                  </Link>
                ) : (
                  top.title
                )}
              </p>
              {top.subtitle ? (
                <p className="m-0 mt-1 text-sm text-[hsl(var(--muted-foreground))]">
                  {top.subtitle}
                </p>
              ) : null}
              {!topHref ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => radio(top)}
                  className="mt-3 cursor-pointer rounded-full bg-[hsl(var(--foreground))] px-4 py-1.5 text-sm font-semibold text-[hsl(var(--background))] disabled:opacity-60"
                >
                  Play
                </button>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}
      {r.songs.length > 0 ? (
        <section className="space-y-2">
          <h2 className="m-0 text-xl font-bold tracking-tight">Songs</h2>
          <MusicTrackList tracks={r.songs} />
        </section>
      ) : null}
      {r.artists.length > 0 ? (
        <MusicShelfRow shelf={{ title: "Artists", items: r.artists }} />
      ) : null}
      {r.albums.length > 0 ? (
        <MusicShelfRow shelf={{ title: "Albums", items: r.albums }} />
      ) : null}
      {r.videos.length > 0 ? (
        <MusicShelfRow shelf={{ title: "Videos", items: r.videos }} />
      ) : null}
      {r.playlists.length > 0 ? (
        <MusicShelfRow shelf={{ title: "Playlists", items: r.playlists }} />
      ) : null}
    </div>
  );
}
