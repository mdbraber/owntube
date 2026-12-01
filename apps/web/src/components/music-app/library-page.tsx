"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { AppServerCard } from "@/components/app-server-card";
import { MusicCard } from "@/components/music/music-card";
import { MusicTrackList } from "@/components/music/music-track-list";
import { useMusicPlayer } from "@/components/music-app/music-player";
import { PlayGlyph, ShuffleGlyph } from "@/components/music-app/player-glyphs";
import type { WebMusicItem } from "@/server/music/catalog";
import { trpc } from "@/trpc/react";

export type LibraryTab =
  | "playlists"
  | "songs"
  | "albums"
  | "artists"
  | "history";

const TABS: Array<[LibraryTab, string]> = [
  ["playlists", "Playlists"],
  ["songs", "Songs"],
  ["albums", "Albums"],
  ["artists", "Artists"],
  ["history", "History"],
];

/** An OwnTube playlist's video as a music track (its channel stands for the artist). */
export function videoAsTrack(v: {
  videoId: string;
  videoTitle: string;
  thumbnailUrl?: string;
  durationSeconds?: number;
  channelId?: string | null;
  channelName?: string | null;
}): WebMusicItem {
  return {
    kind: "video",
    id: v.videoId,
    title: v.videoTitle,
    artists: v.channelName
      ? [
          {
            name: v.channelName,
            ...(v.channelId?.startsWith("UC")
              ? { channelId: v.channelId }
              : {}),
          },
        ]
      : [],
    ...(v.thumbnailUrl ? { thumbnailUrl: v.thumbnailUrl } : {}),
    ...(v.durationSeconds ? { durationSec: v.durationSeconds } : {}),
  };
}

function SignInPrompt() {
  return (
    <div className="mx-auto max-w-md pt-16 text-center">
      <p className="font-bold text-2xl">Your library</p>
      <p className="mt-2 text-white/60">
        Sign in to like songs, save albums, playlists and artists, and see what
        you played.
      </p>
      <Link
        href="/login?callbackUrl=%2Fmusic%2Flibrary"
        className="mt-6 inline-block rounded-full bg-white px-6 py-2.5 font-medium text-black"
      >
        Sign in
      </Link>
    </div>
  );
}

/** Library: playlists (liked songs, yours, saved), songs, albums, artists, history. */
export function LibraryPage({ tab }: { tab: LibraryTab }) {
  const signedIn = trpc.auth.session.useQuery().data?.authed;
  // The query cache comes back from storage before hydration: decide after it.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (mounted && signedIn === false)
    return (
      <>
        <SignInPrompt />
        <AppServerCard className="mx-auto mt-10 max-w-md" />
      </>
    );
  return (
    <div className="space-y-6">
      <h1 className="m-0 font-bold text-3xl tracking-tight">Library</h1>
      <nav className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map(([key, label]) => (
          <Link
            key={key}
            href={
              key === "playlists"
                ? "/music/library"
                : `/music/library?tab=${key}`
            }
            className={`shrink-0 rounded-lg px-3.5 py-1.5 font-medium text-sm transition ${tab === key ? "bg-white text-black" : "bg-white/10 text-white hover:bg-white/20"}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {tab === "playlists" ? (
        <PlaylistsTab />
      ) : tab === "songs" ? (
        <SongsTab />
      ) : tab === "history" ? (
        <HistoryTab />
      ) : (
        <SavedGrid kind={tab === "albums" ? "album" : "artist"} />
      )}
      <AppServerCard className="mt-12 max-w-md" />
    </div>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
      {children}
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="py-10 text-center text-white/60">{children}</p>;
}

function PlaylistsTab() {
  const router = useRouter();
  const utils = trpc.useUtils();
  const own = trpc.playlists.list.useQuery();
  const saved = trpc.musicLibrary.list.useQuery({ kind: "playlist" });
  const create = trpc.playlists.create.useMutation({
    onSuccess: ({ id }) => {
      void utils.playlists.list.invalidate();
      router.push(`/music/library/playlist/${id}`);
    },
  });
  return (
    <Grid>
      <Link href="/music/library?tab=songs" className="group block">
        <div className="flex aspect-square items-center justify-center rounded-md bg-gradient-to-br from-[#5b2ea6] to-[#c13584]">
          <svg
            viewBox="0 0 24 24"
            className="h-14 w-14 text-white"
            aria-hidden="true"
          >
            <path
              d="M12 20.5s-7.5-4.4-9.3-9.1C1.5 8.2 3.6 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.7 1.2-1.6 2.8-2.7 4.8-2.7 3.6 0 5.7 3.7 4.5 6.9-1.8 4.7-9.3 9.1-9.3 9.1z"
              fill="currentColor"
            />
          </svg>
        </div>
        <p className="mt-2 font-medium">Liked songs</p>
        <p className="text-sm text-white/60">Auto playlist</p>
      </Link>
      <button
        type="button"
        onClick={() => {
          const name = window.prompt("Playlist name");
          if (name?.trim()) create.mutate({ name: name.trim() });
        }}
        className="block text-left"
      >
        <div className="flex aspect-square items-center justify-center rounded-md border border-white/20 border-dashed text-5xl text-white/60 hover:bg-white/5">
          +
        </div>
        <p className="mt-2 font-medium">New playlist</p>
      </button>
      {(own.data ?? []).map((p) => (
        <Link
          key={p.id}
          href={`/music/library/playlist/${p.id}`}
          className="group block"
        >
          <div className="aspect-square overflow-hidden rounded-md bg-white/10">
            {p.previewVideoIds[0] ? (
              // biome-ignore lint/performance/noImgElement: gateway-proxied image, sized by CSS.
              <img
                src={`/media/img/yti/vi/${encodeURIComponent(p.previewVideoIds[0])}/hqdefault.jpg`}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover"
              />
            ) : null}
          </div>
          <p className="mt-2 truncate font-medium">{p.name}</p>
          <p className="text-sm text-white/60">
            Playlist • {p.itemCount} {p.itemCount === 1 ? "song" : "songs"}
          </p>
        </Link>
      ))}
      {(saved.data ?? []).map((item) => (
        <MusicCard key={`p:${item.id}`} item={item} grid />
      ))}
    </Grid>
  );
}

function SavedGrid({ kind }: { kind: "album" | "artist" }) {
  const list = trpc.musicLibrary.list.useQuery({ kind });
  if (list.isLoading) return null;
  if (!list.data?.length)
    return (
      <Empty>
        {kind === "album"
          ? "Albums you save show up here."
          : "Artists you save show up here."}
      </Empty>
    );
  return (
    <Grid>
      {list.data.map((item) => (
        <MusicCard key={item.id} item={item} grid />
      ))}
    </Grid>
  );
}

export function PlayAllButtons({
  tracks,
}: {
  tracks: readonly WebMusicItem[];
}) {
  const player = useMusicPlayer();
  if (tracks.length === 0) return null;
  return (
    <div className="flex gap-3">
      <button
        type="button"
        onClick={() => player.playTracks(tracks, 0)}
        className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 font-medium text-black"
      >
        <PlayGlyph className="h-5 w-5" /> Play
      </button>
      <button
        type="button"
        onClick={() => player.playTracks(tracks, 0, { shuffle: true })}
        className="inline-flex items-center gap-2 rounded-full border border-white/25 px-5 py-2 font-medium"
      >
        <ShuffleGlyph /> Shuffle
      </button>
    </div>
  );
}

function SongsTab() {
  const list = trpc.musicLibrary.list.useQuery({ kind: "song" });
  if (list.isLoading) return null;
  if (!list.data?.length)
    return <Empty>Songs you like (the heart) show up here.</Empty>;
  return (
    <div className="space-y-4">
      <PlayAllButtons tracks={list.data} />
      <MusicTrackList tracks={list.data} />
    </div>
  );
}

function HistoryTab() {
  const list = trpc.musicLibrary.recent.useQuery({ limit: 200 });
  if (list.isLoading) return null;
  if (!list.data?.length) return <Empty>Songs you play show up here.</Empty>;
  return <MusicTrackList tracks={list.data} />;
}

/** Home's first shelf, signed in: the songs played last. */
export function RecentlyPlayedShelf() {
  const signedIn = trpc.auth.session.useQuery().data?.authed ?? false;
  const recent = trpc.musicLibrary.recent.useQuery(
    { limit: 20 },
    { enabled: signedIn },
  );
  const player = useMusicPlayer();
  const tracks = recent.data ?? [];
  if (tracks.length === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="m-0 font-bold text-xl tracking-tight">Listen again</h2>
      <div className="-mx-1 flex gap-4 overflow-x-auto px-1 pb-2">
        {tracks.map((t, i) => (
          <button
            key={t.id}
            type="button"
            onClick={() => player.playTracks(tracks, i)}
            className="w-40 shrink-0 text-left"
          >
            {t.thumbnailUrl ? (
              // biome-ignore lint/performance/noImgElement: gateway-proxied image, sized by CSS.
              <img
                src={t.thumbnailUrl}
                alt=""
                loading="lazy"
                className="aspect-square w-full rounded-md object-cover"
              />
            ) : (
              <div className="aspect-square w-full rounded-md bg-white/10" />
            )}
            <p className="mt-2 truncate font-medium text-sm">{t.title}</p>
            <p className="truncate text-white/60 text-xs">
              {t.artists.map((a) => a.name).join(", ")}
            </p>
          </button>
        ))}
      </div>
    </section>
  );
}
