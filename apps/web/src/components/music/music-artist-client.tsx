"use client";

import { useState } from "react";
import { MusicShelfRow } from "@/components/music/music-shelf";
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

/** An artist: header, top songs as a track list, the other shelves as rows. */
export function MusicArtistClient({ channelId }: { channelId: string }) {
  const query = trpc.music.artist.useQuery(
    { channelId },
    { staleTime: 30 * 60_000, retry: 1 },
  );
  const { play, radio, busy } = usePlayTracks();
  const [showAll, setShowAll] = useState(false);
  const { signedIn, saved } = useLibrarySaved([
    { kind: "artist", id: channelId },
  ]);
  if (query.isPending) return <MusicLoading what="artist" />;
  if (query.isError) return <MusicError what="this artist" />;
  const { artist, shelves } = query.data;
  const songsShelf = shelves.find((s) =>
    s.items.every((i) => i.kind === "song" || i.kind === "video"),
  );
  const topSongs =
    songsShelf?.title === shelves[0]?.title ? songsShelf : undefined;
  const rest = shelves.filter((s) => s !== topSongs);
  const description = artist.description ?? "";
  return (
    <div className="space-y-8">
      <header className="relative overflow-hidden rounded-[var(--radius-card)] bg-[hsl(var(--muted))]">
        {artist.imageUrl ? (
          // biome-ignore lint/performance/noImgElement: gateway-proxied image, sized by CSS.
          <img
            src={artist.imageUrl}
            alt=""
            className="h-56 w-full object-cover sm:h-72"
          />
        ) : (
          <div className="h-40" />
        )}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-5 text-white">
          <h1 className="m-0 text-3xl font-extrabold tracking-tight sm:text-4xl">
            {artist.name}
          </h1>
          <div className="mt-3 flex gap-2">
            {topSongs ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => play(topSongs.items)}
                className="cursor-pointer rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-black disabled:opacity-60"
              >
                Play
              </button>
            ) : null}
            {topSongs?.items[0] ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => topSongs.items[0] && radio(topSongs.items[0])}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/60 px-4 py-1.5 text-sm font-semibold disabled:opacity-60"
              >
                <RadioGlyph /> Radio
              </button>
            ) : null}
            {signedIn ? (
              <LibraryButton
                variant="pill"
                saved={saved.has(`artist:${channelId}`)}
                item={{
                  kind: "artist",
                  id: channelId,
                  title: artist.name,
                  artists: [],
                  ...(artist.imageUrl ? { thumbnailUrl: artist.imageUrl } : {}),
                }}
                className="py-1.5"
              />
            ) : null}
          </div>
        </div>
      </header>
      {description ? (
        <p className="m-0 max-w-3xl whitespace-pre-line text-sm text-[hsl(var(--muted-foreground))]">
          {showAll || description.length <= 320
            ? description
            : `${description.slice(0, 320).trimEnd()}… `}
          {description.length > 320 ? (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="cursor-pointer font-medium text-[hsl(var(--foreground))] hover:underline"
            >
              {showAll ? " Less" : "More"}
            </button>
          ) : null}
        </p>
      ) : null}
      {topSongs ? (
        <section className="space-y-2">
          <h2 className="m-0 text-xl font-bold tracking-tight">
            {topSongs.title}
          </h2>
          <MusicTrackList tracks={topSongs.items} />
        </section>
      ) : null}
      {rest.map((shelf, i) => (
        <MusicShelfRow key={`${shelf.title}-${i}`} shelf={shelf} />
      ))}
    </div>
  );
}
