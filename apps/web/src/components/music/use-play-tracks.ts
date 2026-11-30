"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { writeWatchQueue } from "@/components/player/watch-queue";
import { watchHref } from "@/lib/yt-routes";
import type { WebMusicItem } from "@/server/music/catalog";
import { trpc } from "@/trpc/react";

/** Most tracks queued behind the one that starts (the queue's own limit is 200). */
const QUEUE_MAX = 199;

type Track = Pick<WebMusicItem, "id" | "title" | "artists">;

/**
 * Plays music through the ordinary watch page: the first track opens there
 * and the rest become the queue, so autoplay walks through them. Signed in,
 * the queue is the server's (QueueSync mirrors it); signed out, the local one.
 */
export function usePlayTracks() {
  const router = useRouter();
  const utils = trpc.useUtils();
  const authed = trpc.auth.session.useQuery().data?.authed ?? false;
  const replace = trpc.queue.replace.useMutation({
    onSettled: () => utils.queue.list.invalidate(),
  });
  const [busy, setBusy] = useState(false);

  const play = useCallback(
    async (tracks: readonly Track[], start = 0) => {
      const ordered = tracks.slice(start);
      const [first, ...rest] = ordered;
      if (!first) return;
      const next = rest.slice(0, QUEUE_MAX);
      setBusy(true);
      try {
        if (authed) {
          await replace
            .mutateAsync({
              items: next.map((t) => ({
                videoId: t.id,
                title: t.title || t.id,
                ...(t.artists[0]?.channelId
                  ? { channelId: t.artists[0].channelId }
                  : {}),
              })),
            })
            .catch(() => undefined);
        } else {
          writeWatchQueue(
            next.map((t) => ({ href: watchHref(t.id), title: t.title })),
          );
        }
        router.push(watchHref(first.id));
      } finally {
        setBusy(false);
      }
    },
    [authed, replace, router],
  );

  /** YouTube Music's radio for a track: the track, then what YouTube Music would play after it. */
  const radio = useCallback(
    async (track: Track) => {
      setBusy(true);
      try {
        const up = await utils.music.upNext
          .fetch({ videoId: track.id })
          .catch(() => ({ tracks: [] as WebMusicItem[] }));
        const tracks = up.tracks.some((t) => t.id === track.id)
          ? up.tracks
          : [track, ...up.tracks];
        const start = tracks.findIndex((t) => t.id === track.id);
        await play(tracks, Math.max(0, start));
      } finally {
        setBusy(false);
      }
    },
    [play, utils],
  );

  return { play, radio, busy };
}
