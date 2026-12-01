"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useMusicPlayer } from "@/components/music-app/music-player";
import type { WebMusicItem } from "@/server/music/catalog";
import { trpc } from "@/trpc/react";

/** A track's ⋮ menu: play next, add to the queue, add to a playlist, its album. */
export function TrackMenu({ track }: { track: WebMusicItem }) {
  const player = useMusicPlayer();
  const [open, setOpen] = useState(false);
  const [toPlaylist, setToPlaylist] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);
  const signedIn = trpc.auth.session.useQuery().data?.authed ?? false;
  const playlists = trpc.playlists.list.useQuery(undefined, {
    enabled: open && toPlaylist && signedIn,
  });
  const utils = trpc.useUtils();
  const add = trpc.playlists.addItem.useMutation({
    onSuccess: () => void utils.playlists.invalidate(),
  });

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) {
        setOpen(false);
        setToPlaylist(false);
      }
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [open]);

  const done = (text: string) => {
    setNote(text);
    setTimeout(() => {
      setNote(null);
      setOpen(false);
      setToPlaylist(false);
    }, 900);
  };

  const item =
    "block w-full rounded-md px-3 py-2 text-left text-sm text-white hover:bg-white/10";
  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`More for ${track.title}`}
        className="rounded-full p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <circle cx="12" cy="5.5" r="1.7" fill="currentColor" />
          <circle cx="12" cy="12" r="1.7" fill="currentColor" />
          <circle cx="12" cy="18.5" r="1.7" fill="currentColor" />
        </svg>
      </button>
      {open ? (
        <div className="absolute top-9 right-0 z-30 w-60 rounded-lg bg-[#282828] p-1.5 shadow-2xl">
          {note ? (
            <p className="px-3 py-2 text-sm text-white/80">{note}</p>
          ) : toPlaylist ? (
            <div className="max-h-72 overflow-y-auto">
              {(playlists.data ?? []).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={item}
                  onClick={() =>
                    add.mutate(
                      {
                        playlistId: p.id,
                        videoId: track.id,
                        ...(track.artists[0]?.channelId
                          ? { channelId: track.artists[0].channelId }
                          : {}),
                      },
                      { onSuccess: () => done(`Added to ${p.name}`) },
                    )
                  }
                >
                  {p.name}
                </button>
              ))}
              {playlists.data?.length === 0 ? (
                <p className="px-3 py-2 text-sm text-white/60">
                  No playlists yet: make one in Library.
                </p>
              ) : null}
            </div>
          ) : (
            <>
              <button
                type="button"
                className={item}
                onClick={() => {
                  player.playNext(track);
                  done("Plays next");
                }}
              >
                Play next
              </button>
              <button
                type="button"
                className={item}
                onClick={() => {
                  player.addToQueue(track);
                  done("Added to the queue");
                }}
              >
                Add to queue
              </button>
              <button
                type="button"
                className={item}
                onClick={() => void player.playRadio(track)}
              >
                Start radio
              </button>
              {signedIn ? (
                <button
                  type="button"
                  className={item}
                  onClick={() => setToPlaylist(true)}
                >
                  Add to playlist…
                </button>
              ) : null}
              {track.album ? (
                <Link
                  href={`/music/album/${encodeURIComponent(track.album.id)}`}
                  className={item}
                >
                  Go to album
                </Link>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
